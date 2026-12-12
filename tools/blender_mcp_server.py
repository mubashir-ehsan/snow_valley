#!/usr/bin/env python3
"""Minimal stdio MCP server that talks to the Blender socket bridge.

Add to ~/.config/opencode/mcp.json as a local server:
  "blender": {
    "type": "local",
    "command": ["/usr/bin/python3", "/path/to/tools/blender_mcp_server.py"],
    "protocol": "legacy"
  }
"""
import json
import socket
import sys

HOST = "127.0.0.1"
PORT = 9876

TOOLS = [
    {
        "name": "execute_blender_code",
        "description": "Run Python code inside the running Blender instance. Set a variable named `result` to return text.",
        "inputSchema": {
            "type": "object",
            "properties": {"code": {"type": "string", "description": "Python code to execute"}},
            "required": ["code"],
        },
    },
    {
        "name": "get_scene_info",
        "description": "List objects, types and locations in the current Blender scene.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "get_object_info",
        "description": "Get details of one Blender object by name.",
        "inputSchema": {
            "type": "object",
            "properties": {"name": {"type": "string"}},
            "required": ["name"],
        },
    },
    {
        "name": "export_glb",
        "description": "Export the current Blender scene to a GLB file.",
        "inputSchema": {
            "type": "object",
            "properties": {"filepath": {"type": "string"}},
            "required": ["filepath"],
        },
    },
]


def blender_request(code):
    try:
        with socket.create_connection((HOST, PORT), timeout=130) as sock:
            sock.settimeout(130)
            sock.sendall(json.dumps({"code": code}).encode("utf-8") + b"\n")
            data = b""
            while b"\n" not in data:
                chunk = sock.recv(65536)
                if not chunk:
                    break
                data += chunk
            return json.loads(data.decode("utf-8").split("\n", 1)[0])
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": f"Cannot reach Blender on {HOST}:{PORT}: {exc}"}


def make_code(name, args):
    if name == "execute_blender_code":
        return args.get("code", "")
    if name == "get_scene_info":
        return """
import json
result = json.dumps([
    {"name": o.name, "type": o.type, "location": [round(v, 4) for v in o.location]}
    for o in bpy.data.objects
], indent=2)
"""
    if name == "get_object_info":
        obj_name = str(args.get("name", "")).replace('"', '\\"')
        return f"""
import json
obj = bpy.data.objects.get("{obj_name}")
result = json.dumps({{
    "name": obj.name,
    "type": obj.type,
    "location": [round(v, 4) for v in obj.location],
    "dimensions": [round(v, 4) for v in obj.dimensions],
    "materials": [m.name for m in obj.data.materials] if getattr(obj, "data", None) else [],
}} if obj else {{"error": "object not found"}}, indent=2)
"""
    if name == "export_glb":
        path = str(args.get("filepath", "")).replace('"', '\\"')
        return f"""
bpy.ops.export_scene.gltf(filepath="{path}", export_format="GLB", export_yup=True)
result = "Exported GLB to {path}"
"""
    return ""


def handle(msg):
    method = msg.get("method")
    msg_id = msg.get("id")

    if method == "initialize":
        params = msg.get("params") or {}
        return {
            "jsonrpc": "2.0",
            "id": msg_id,
            "result": {
                "protocolVersion": params.get("protocolVersion", "2024-11-05"),
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": "blender", "version": "1.0.0"},
            },
        }

    if method in ("notifications/initialized", "initialized", "ping"):
        if msg_id is None:
            return None
        return {"jsonrpc": "2.0", "id": msg_id, "result": {}}

    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": msg_id, "result": {"tools": TOOLS}}

    if method == "tools/call":
        params = msg.get("params") or {}
        name = params.get("name")
        args = params.get("arguments") or {}
        if name not in {t["name"] for t in TOOLS}:
            return {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {"content": [{"type": "text", "text": f"Unknown tool: {name}"}], "isError": True},
            }
        response = blender_request(make_code(name, args))
        text = response.get("result") if response.get("ok") else response.get("error")
        return {
            "jsonrpc": "2.0",
            "id": msg_id,
            "result": {
                "content": [{"type": "text", "text": str(text)}],
                "isError": not response.get("ok", False),
            },
        }

    if msg_id is None:
        return None
    return {
        "jsonrpc": "2.0",
        "id": msg_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            continue
        response = handle(msg)
        if response is not None:
            sys.stdout.write(json.dumps(response) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
