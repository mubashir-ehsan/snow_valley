"""Run inside Blender to expose a tiny local command socket on 127.0.0.1:9876.

Start with:
  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/blender_socket.py

The persistent timer keeps background Blender alive and executes incoming
Python code on the main thread. This is the Blender side of the MCP bridge.
"""
import bpy
import json
import queue
import socket
import threading
import traceback

HOST = "127.0.0.1"
PORT = 9876

command_queue = queue.Queue()
result_queue = queue.Queue()


def server_loop():
    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((HOST, PORT))
    server.listen(4)
    print(f"BLENDER SOCKET READY on {HOST}:{PORT}", flush=True)

    while True:
        conn, _ = server.accept()
        with conn:
            stream = conn.makefile("rwb")
            try:
                line = stream.readline()
                if not line:
                    continue
                request = json.loads(line.decode("utf-8"))
                command_queue.put(request.get("code", ""))
                try:
                    response = result_queue.get(timeout=120)
                except queue.Empty:
                    response = {"ok": False, "error": "Blender command timed out"}
            except Exception as exc:  # noqa: BLE001
                response = {"ok": False, "error": str(exc)}
            stream.write(json.dumps(response).encode("utf-8") + b"\n")
            stream.flush()


threading.Thread(target=server_loop, daemon=True).start()
print("BLENDER MCP BRIDGE ACTIVE", flush=True)

# Keep the background process alive and execute incoming code on the main thread.
while True:
    try:
        code = command_queue.get(timeout=0.1)
    except queue.Empty:
        continue

    namespace = {"bpy": bpy, "__name__": "__main__"}
    try:
        exec(code, namespace)
        value = namespace.get("result", "")
        if not isinstance(value, str):
            value = repr(value)
        response = {"ok": True, "result": value}
    except Exception:  # noqa: BLE001
        response = {"ok": False, "error": traceback.format_exc()}

    result_queue.put(response)
