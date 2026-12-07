"""Standard-library client for Arcadian's v1 API."""
import json
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ArcadianError(RuntimeError):
    def __init__(self, status, result):
        self.status = status
        self.result = result
        super().__init__(result.get("error") or result.get("reason") or f"Arcadian HTTP {status}")


class Arcadian:
    def __init__(self, origin, operator_token=None):
        self.origin = origin.rstrip("/")
        self.operator_token = operator_token
        self._opener = build_opener(_NoRedirect())

    def _request(self, path, body=None, operator=False):
        headers = {}
        if operator:
            if not self.operator_token:
                raise ValueError("This call requires an operator token")
            headers["x-desk-token"] = self.operator_token
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        try:
            with self._opener.open(Request(self.origin + path, data=data, headers=headers), timeout=125) as response:
                return json.load(response)
        except HTTPError as error:
            try:
                result = json.load(error)
            except ValueError:
                result = {}
            raise ArcadianError(error.code, result) from error

    def markets(self, network="All networks"):
        return self._request("/v1/markets?" + urlencode({"network": network}))

    def research(self, query):
        return self._request("/v1/research/query", {"query": query})

    def simulate(self, **quote_parameters):
        return self._request("/v1/trades/simulate", quote_parameters)

    def preview(self, subject, maximum_spend_usdc):
        return self._request("/v1/trades/review", {
            "subject": subject, "maximumSpendUsdc": maximum_spend_usdc, "preview": True,
        })

    def review(self, subject, maximum_spend_usdc, request_id):
        parsed = UUID(request_id)
        if parsed.version != 4:
            raise ValueError("Provide a stable UUID v4")
        return self._request("/v1/trades/review", {
            "subject": subject, "maximumSpendUsdc": maximum_spend_usdc, "requestId": str(parsed),
        }, operator=True)

    def history(self):
        return self._request("/v1/reviews", operator=True)

    def reconcile(self, request_id, transactions=None):
        return self._request("/v1/reviews/" + quote(request_id, safe="") + "/reconcile",
                             {"transactions": transactions or {}}, operator=True)

    def verify(self, memo, trusted_signer, subject):
        return self._request("/v1/memos/verify", {"memo": memo, "trustedSigner": trusted_signer, "subject": subject})
