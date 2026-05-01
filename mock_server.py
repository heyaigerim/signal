"""
Signal Pipeline — Mock API Server
==================================
Simulates two APIs for the Signal agentic outbound pipeline:
  1. Prospect Enrichment API  (GET /api/v1/enrich)
  2. CRM API                  (POST/GET/PUT /api/v1/crm/contacts)

Run:      python mock_server.py
Base URL: http://localhost:5001
Health:   GET /health

Auth
----
  Enrichment API : Bearer enrich_key_signal_2026
  CRM API        : Bearer crm_key_signal_2026

Rate Limits
-----------
  Enrichment : 20 req/min  → 429 with retry_after_seconds
  CRM write  : 10 req/min  → 429 with retry_after_seconds
  CRM search : 30 req/min

Behaviors
---------
  - ~5% of enrichment calls return 500 (simulates upstream flakiness)
  - CRM pre-seeded with 10 existing contacts (triggers conflict / skip logic)
  - Enrichment data is deterministic per firm_id (seeded RNG)
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import time, random, hashlib

app = Flask(__name__)
CORS(app)

ENRICH_TOKEN = "enrich_key_signal_2026"
CRM_TOKEN    = "crm_key_signal_2026"

# ── Rate limiting ──────────────────────────────────────────────────────────────
_rate = {
    "enrich":     {"max": 20, "window": 60, "calls": []},
    "crm_write":  {"max": 10, "window": 60, "calls": []},
    "crm_search": {"max": 30, "window": 60, "calls": []},
}

def check_rate(bucket):
    now = time.time()
    rl = _rate[bucket]
    rl["calls"] = [t for t in rl["calls"] if now - t < rl["window"]]
    if len(rl["calls"]) >= rl["max"]:
        retry = int(rl["window"] - (now - rl["calls"][0])) + 1
        return False, retry
    rl["calls"].append(now)
    return True, 0

def check_auth(req, token):
    auth = req.headers.get("Authorization", "")
    return auth.startswith("Bearer ") and auth[7:].strip() == token

# ── Enrichment data generator ──────────────────────────────────────────────────
TECH_TOOLS = [
    "Salesforce", "HubSpot", "Outreach", "Apollo", "Clay",
    "ZoomInfo", "Gong", "Chorus", "Clari", "Mixpanel",
    "Segment", "Amplitude", "Looker", "Tableau", "dbt",
    "Notion", "Confluence", "Jira", "Linear", "Asana",
    # AI/automation tools — presence = proven AI buyer
    "Amplemarket", "Lavender", "Regie", "Persado", "Writer",
]
AI_TOOLS = {"Amplemarket", "Lavender", "Regie", "Persado", "Writer"}

CERTIFICATIONS  = ["SOC2 Type II", "ISO 27001", "GDPR Compliant", "CCPA Compliant", "PCI DSS"]
COMPLIANCE_FLAGS = ["clean", "clean", "clean", "clean", "minor_issue", "under_review"]
GROWTH_TRENDS    = ["growing", "growing", "stable", "stable", "declining"]
HIRING_SIGNALS   = [
    "none", "none", "none",
    "posted_sales_role", "posted_ops_role", "posted_multiple_roles"
]
INDUSTRIES = [
    "FinTech", "HealthTech", "EdTech", "PropTech", "InsurTech",
    "LegalTech", "HRTech", "MarTech", "RetailTech", "CleanTech"
]

def enrich(firm_id: str) -> dict:
    seed = int(hashlib.md5(firm_id.encode()).hexdigest()[:8], 16)
    rng  = random.Random(seed)

    tech_stack       = rng.sample(TECH_TOOLS, rng.randint(2, 6))
    has_ai_tool      = any(t in AI_TOOLS for t in tech_stack)
    compliance_status = rng.choice(COMPLIANCE_FLAGS)

    return {
        "firm_id":  firm_id,
        "enriched": True,
        "data": {
            "tech_stack":          tech_stack,
            "has_ai_competitor":   has_ai_tool,
            "industry":            rng.choice(INDUSTRIES),
            "certifications":      rng.sample(CERTIFICATIONS, rng.randint(1, 3)),
            "fee_model":           rng.choice(["fee_only", "fee_only", "fee_based", "commission_hybrid"]),
            "compliance_status":   compliance_status,
            "yoy_arr_growth_pct":  round(rng.uniform(-5, 45), 1),
            "growth_trend":        rng.choice(GROWTH_TRENDS),
            "avg_contract_value":  rng.choice([8000, 12000, 18000, 24000, 36000, 60000]),
            "employee_count":      rng.randint(10, 500),
            "funding_stage":       rng.choice(["Bootstrapped", "Seed", "Series A", "Series B", "Series C", "Public"]),
            "social_presence": {
                "linkedin_followers":        rng.randint(100, 20000),
                "has_podcast":               rng.choice([True, False, False, False]),
                "conference_appearances_12mo": rng.randint(0, 10),
            },
            "firm_age_years":   rng.randint(1, 20),
            "hiring_signals":   rng.choice(HIRING_SIGNALS),
            "last_funding_date": f"202{rng.randint(2,5)}-{rng.randint(1,12):02d}-{rng.randint(1,28):02d}",
        }
    }

# ── CRM seed data (10 existing contacts) ──────────────────────────────────────
_CRM_SEED = [
    {"firm_id": "214388", "email": "sarah.kim@pacificgrowth.com",     "name": "Sarah Kim",
     "status": "prospect",  "stage": "demo_scheduled", "owner": "alex.r@signal.io",
     "last_contacted": "2026-04-01", "notes": "Interested in AI outreach automation."},
    {"firm_id": "331205", "email": "james.wu@summitadvisors.com",     "name": "James Wu",
     "status": "prospect",  "stage": "qualified",      "owner": "priya.m@signal.io",
     "last_contacted": "2026-03-28", "notes": "Large team. Evaluating vs Clay."},
    {"firm_id": "178902", "email": "lisa.chen@horizoncapital.com",    "name": "Lisa Chen",
     "status": "prospect",  "stage": "cold_outreach",  "owner": "alex.r@signal.io",
     "last_contacted": "2026-03-10", "notes": "No response to first two touches."},
    {"firm_id": "445521", "email": "david.park@keystonefg.com",       "name": "David Park",
     "status": "customer",  "stage": "active_customer","owner": "system",
     "last_contacted": "2026-04-10", "notes": "Paying since Feb 2026. Power user."},
    {"firm_id": "267190", "email": "nina.patel@blueridgepartners.com","name": "Nina Patel",
     "status": "prospect",  "stage": "nurture",        "owner": "priya.m@signal.io",
     "last_contacted": "2026-02-14", "notes": "Timing not right. Follow up Q3."},
    {"firm_id": "389034", "email": "tom.ohara@goldengatecap.com",     "name": "Tom O'Hara",
     "status": "prospect",  "stage": "qualified",      "owner": "alex.r@signal.io",
     "last_contacted": "2026-04-05", "notes": "Warm intro. Very interested."},
    {"firm_id": "512678", "email": "amy.zhou@vistafin.com",           "name": "Amy Zhou",
     "status": "customer",  "stage": "active_customer","owner": "system",
     "last_contacted": "2026-04-12", "notes": "Using pipeline automation daily."},
    {"firm_id": "234891", "email": "raj.sharma@lakefrontadv.com",     "name": "Raj Sharma",
     "status": "prospect",  "stage": "demo_completed", "owner": "priya.m@signal.io",
     "last_contacted": "2026-04-08", "notes": "Demo went well. Needs legal review."},
    {"firm_id": "301456", "email": "kate.russo@empirewm.com",         "name": "Kate Russo",
     "status": "prospect",  "stage": "cold_outreach",  "owner": "alex.r@signal.io",
     "last_contacted": "2026-03-20", "notes": "Sent initial sequence. Awaiting reply."},
    {"firm_id": "456123", "email": "marcus.lee@pinnaclecg.com",       "name": "Marcus Lee",
     "status": "prospect",  "stage": "qualified",      "owner": "priya.m@signal.io",
     "last_contacted": "2026-03-31", "notes": "380 employees. Interested in enterprise tier."},
]

CRM_DB      = {c["firm_id"]: c for c in _CRM_SEED}
CRM_CREATED = {}

# ── Endpoints ──────────────────────────────────────────────────────────────────

@app.route("/api/v1/enrich", methods=["GET"])
def enrich_endpoint():
    if not check_auth(request, ENRICH_TOKEN):
        return jsonify({"error": "unauthorized",
                        "message": "Invalid or missing Bearer token. "
                                   "Use: Authorization: Bearer enrich_key_signal_2026"}), 401

    ok, retry = check_rate("enrich")
    if not ok:
        return jsonify({"error": "rate_limited",
                        "message": "Max 20 req/min.",
                        "retry_after_seconds": retry}), 429

    firm_id = request.args.get("firm_id", "").strip()
    if not firm_id:
        return jsonify({"error": "bad_request", "message": "Missing required param: firm_id"}), 400

    try:
        int(firm_id)
    except ValueError:
        return jsonify({"error": "bad_request", "message": "firm_id must be numeric"}), 400

    if firm_id == "0":
        return jsonify({"firm_id": firm_id, "enriched": False, "data": None}), 200

    # ~5% upstream flakiness
    if random.random() < 0.05:
        return jsonify({"error": "internal_error",
                        "message": "Upstream provider temporarily unavailable"}), 500

    time.sleep(random.uniform(0.05, 0.2))  # realistic latency
    return jsonify(enrich(firm_id)), 200


@app.route("/api/v1/crm/contacts/search", methods=["GET"])
def crm_search():
    if not check_auth(request, CRM_TOKEN):
        return jsonify({"error": "unauthorized",
                        "message": "Use: Authorization: Bearer crm_key_signal_2026"}), 401

    ok, retry = check_rate("crm_search")
    if not ok:
        return jsonify({"error": "rate_limited", "retry_after_seconds": retry}), 429

    firm_id = request.args.get("firm_id", "").strip()
    email   = request.args.get("email", "").strip().lower()

    if not firm_id and not email:
        return jsonify({"error": "bad_request",
                        "message": "Provide firm_id or email param"}), 400

    results = []
    for db in [CRM_DB, CRM_CREATED]:
        if firm_id and firm_id in db:
            c = db[firm_id]
            if c not in results:
                results.append(c)
        if email:
            for c in db.values():
                if c.get("email", "").lower() == email and c not in results:
                    results.append(c)

    return jsonify({"results": results, "total": len(results)}), 200


@app.route("/api/v1/crm/contacts", methods=["POST"])
def crm_create():
    if not check_auth(request, CRM_TOKEN):
        return jsonify({"error": "unauthorized"}), 401

    ok, retry = check_rate("crm_write")
    if not ok:
        return jsonify({"error": "rate_limited", "retry_after_seconds": retry}), 429

    data = request.get_json()
    if not data:
        return jsonify({"error": "bad_request", "message": "Body must be JSON"}), 400

    required = ["name", "email", "firm_name", "firm_id"]
    missing  = [f for f in required if f not in data]
    if missing:
        return jsonify({"error": "bad_request",
                        "message": f"Missing fields: {', '.join(missing)}"}), 400

    firm_id = str(data["firm_id"])
    if firm_id in CRM_DB:
        return jsonify({
            "error":            "conflict",
            "message":          f"Contact already exists for firm_id {firm_id}",
            "existing_contact": CRM_DB[firm_id],
            "suggestion":       "Use PUT /api/v1/crm/contacts/{firm_id} to update."
        }), 409

    contact = {
        "firm_id":   firm_id,
        "name":      data["name"],
        "email":     data["email"],
        "firm_name": data["firm_name"],
        "status":    data.get("status", "prospect"),
        "stage":     data.get("stage", "new_lead"),
        "owner":     data.get("owner", "unassigned"),
        "score":     data.get("score"),
        "notes":     data.get("notes", ""),
        "tags":      data.get("tags", []),
        "created_at": "2026-04-25T10:00:00Z",
    }
    CRM_CREATED[firm_id] = contact
    return jsonify({"success": True, "contact": contact, "id": f"crm_{firm_id}"}), 201


@app.route("/api/v1/crm/contacts/<firm_id>", methods=["PUT"])
def crm_update(firm_id):
    if not check_auth(request, CRM_TOKEN):
        return jsonify({"error": "unauthorized"}), 401

    ok, retry = check_rate("crm_write")
    if not ok:
        return jsonify({"error": "rate_limited", "retry_after_seconds": retry}), 429

    data = request.get_json()
    if not data:
        return jsonify({"error": "bad_request", "message": "Body must be JSON"}), 400

    existing = CRM_DB.get(firm_id) or CRM_CREATED.get(firm_id)
    if not existing:
        return jsonify({"error": "not_found",
                        "message": f"No contact for firm_id {firm_id}"}), 404

    updated = []
    for field in ["status", "stage", "owner", "score", "notes", "tags"]:
        if field in data:
            existing[field] = data[field]
            updated.append(field)

    return jsonify({"success": True, "contact": existing, "updated_fields": updated}), 200


@app.route("/api/health", methods=["GET"])
@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status":  "ok",
        "version": "1.0.0",
        "seeded_crm_contacts": len(CRM_DB),
        "endpoints": [
            "GET  /api/v1/enrich?firm_id={id}",
            "GET  /api/v1/crm/contacts/search?firm_id={id}&email={email}",
            "POST /api/v1/crm/contacts",
            "PUT  /api/v1/crm/contacts/{firm_id}",
        ]
    }), 200


if __name__ == "__main__":
    print("\n" + "=" * 60)
    print("  SIGNAL PIPELINE — MOCK API SERVER")
    print("=" * 60)
    print(f"\n  Base URL : http://localhost:5001")
    print(f"\n  Enrichment API")
    print(f"    Token  : Bearer enrich_key_signal_2026")
    print(f"    GET    : /api/v1/enrich?firm_id={{id}}")
    print(f"    Limit  : 20 req/min  |  ~5% 500 errors")
    print(f"\n  CRM API")
    print(f"    Token  : Bearer crm_key_signal_2026")
    print(f"    GET    : /api/v1/crm/contacts/search?firm_id={{id}}")
    print(f"    POST   : /api/v1/crm/contacts")
    print(f"    PUT    : /api/v1/crm/contacts/{{firm_id}}")
    print(f"    Limits : 10 writes/min  |  30 reads/min")
    print(f"\n  Health : GET /health")
    print(f"\n  Pre-seeded CRM contacts : {len(CRM_DB)}")
    print("=" * 60 + "\n")
    app.run(port=5001, debug=False)
