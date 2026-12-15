"""Local fixture session only."""
import os
import secrets

import uvicorn

if __name__ == "__main__":
    os.environ["USE_FIXTURES"] = "true"
    os.environ["STAFF_TOKEN"] = secrets.token_urlsafe(32)
    print("Local demo only | http://127.0.0.1:8000/docs")
    print("Temporary demo staff token:", os.environ["STAFF_TOKEN"])
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000)
