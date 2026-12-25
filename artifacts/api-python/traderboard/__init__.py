"""TraderBoard's server in Python.

It stands in front of the older Node server (artifacts/api-server). Addresses that have moved to Python are
answered here; every other request is passed on unchanged (old_server.py). When nothing is passed on any
more, the older server can go. Both use the same PostgreSQL database.
"""
