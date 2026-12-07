"""Read-only Arcadian MCP adapter. Run with: python mcp.py"""
import json
import os
import sys

from arcadian import Arcadian

CLIENT = Arcadian(os.environ.get("ARCADIAN_ORIGIN", "http://localhost:3000"))
TOOLS = {
    "markets": ("Get a DefiLlama market snapshot", {"network": {"type": "string"}}, []),
    "research": ("Find and assess pools from a question", {"query": {"type": "string"}}, ["query"]),
    "simulate": ("Quote a Base Uniswap v3 trade without signing a transaction", {
        "tokenIn": {"type": "string"}, "tokenOut": {"type": "string"}, "amount": {"type": "string"},
        "mode": {"enum": ["exact-input", "exact-output"]}, "slippageBps": {"type": "integer"},
    }, ["tokenIn", "tokenOut", "amount"]),
    "preview": ("Preview a Trade Desk review without authorizing payment", {
        "subject": {"type": "object", "properties": {
            "chain": {"type": "string"}, "tokenAddress": {"type": "string"}, "notionalUsd": {"type": "number"},
        }, "required": ["chain", "tokenAddress", "notionalUsd"]},
        "maximum_spend_usdc": {"type": "string"},
    }, ["subject", "maximum_spend_usdc"]),
}


def reply(message):
    method = message.get("method")
    if method == "initialize":
        requested = message.get("params", {}).get("protocolVersion")
        protocol = requested if requested in ("2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25") else "2025-11-25"
        return {"protocolVersion": protocol, "capabilities": {"tools": {}},
                "serverInfo": {"name": "arcadian", "version": "1.0.0"}}
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": [
            {"name": name, "description": description, "annotations": {"readOnlyHint": True},
             "inputSchema": {"type": "object", "properties": schema, "required": required, "additionalProperties": False}}
            for name, (description, schema, required) in TOOLS.items()
        ]}
    if method == "tools/call":
        params = message.get("params", {})
        name = params.get("name")
        if name not in TOOLS:
            raise ValueError("Unknown tool")
        try:
            data = getattr(CLIENT, name)(**params.get("arguments", {}))
            return {"content": [{"type": "text", "text": json.dumps(data)}]}
        except Exception as error:
            return {"isError": True, "content": [{"type": "text", "text": str(error)}]}
    raise LookupError("Method not found")


for line in sys.stdin:
    try:
        message = json.loads(line)
    except ValueError:
        print(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}), flush=True)
        continue
    if not isinstance(message, dict):
        print(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid request"}}), flush=True)
        continue
    if "id" not in message:
        continue
    response = {"jsonrpc": "2.0", "id": message["id"]}
    try:
        response["result"] = reply(message)
    except LookupError as error:
        response["error"] = {"code": -32601, "message": str(error)}
    except (TypeError, ValueError, AttributeError) as error:
        response["error"] = {"code": -32602, "message": str(error)}
    print(json.dumps(response), flush=True)
