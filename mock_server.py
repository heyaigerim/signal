"""
Hazel GTM Engineer Assessment — Mock API Server
================================================
Simulates two APIs:
  1. AdvizorPro Enrichment API (GET /api/v1/enrich)
  2. Hazel CRM API (POST /api/v1/crm/contacts, GET /api/v1/crm/contacts/search)

Run: python mock_server.py
Base URL: http://localhost:5001

Auth: Bearer token required for both APIs
  - Enrichment API token: "advizorpro_key_hazel_2026"
  - CRM API token: "crm_key_hazel_2026"

Rate limits:
  - Enrichment: 20 requests/minute (returns 429 if exceeded)
  - CRM write: 10 requests/minute (returns 429 if exceeded)
  - CRM search: 30 requests/minute

Behaviors:
  - ~5% of enrichment calls return 500 (simulates upstream flakiness)
  - CRM search returns existing records (some advisors are already in CRM)
  - Enrichment returns additional signals not in the CSV
"""

from flask import Flask, request, jsonify
import time
import random
import hashlib

app = Flask(__name__)

# ─── Auth tokens ───
ENRICH_TOKEN = "advizorpro_key_hazel_2026"
CRM_TOKEN = "crm_key_hazel_2026"

# ─── Rate limiting state ───
rate_limits = {
    "enrich": {"max": 20, "window": 60, "calls": []},
    "crm_write": {"max": 10, "window": 60, "calls": []},
    "crm_search": {"max": 30, "window": 60, "calls": []},
}

def check_rate_limit(bucket):
    now = time.time()
    rl = rate_limits[bucket]
    rl["calls"] = [t for t in rl["calls"] if now - t < rl["window"]]
    if len(rl["calls"]) >= rl["max"]:
        retry_after = int(rl["window"] - (now - rl["calls"][0])) + 1
        return False, retry_after
    rl["calls"].append(now)
    return True, 0

def check_auth(req, expected_token):
    auth = req.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return False
    return auth[7:].strip() == expected_token

# ─── Enrichment data (keyed by firm_crd) ───
# Generates deterministic but realistic enrichment data based on CRD
def generate_enrichment(firm_crd):
    seed = int(hashlib.md5(str(firm_crd).encode()).hexdigest()[:8], 16)
    rng = random.Random(seed)

    technologies = [
        "Orion", "Black Diamond", "Tamarac", "eMoney", "MoneyGuide",
        "RightCapital", "Holistiplan", "Redtail", "Wealthbox", "Riskalyze",
        "Advyzon", "Morningstar", "YCharts", "Kwanti", "Jump", "Zocks"
    ]
    certifications = ["CFP", "CFA", "CPA", "CIMA", "ChFC", "CLU", "AIF", "CPWA"]
    compliance_flags = ["clean", "clean", "clean", "clean", "minor_disclosure", "pending_review"]
    growth_trends = ["growing", "growing", "stable", "stable", "declining"]

    tech_stack = rng.sample(technologies, rng.randint(2, 5))
    has_hazel_competitor = any(t in tech_stack for t in ["Jump", "Zocks", "Holistiplan"])

    return {
        "firm_crd": firm_crd,
        "enriched": True,
        "data": {
            "tech_stack": tech_stack,
            "has_ai_competitor": has_hazel_competitor,
            "primary_certifications": rng.sample(certifications, rng.randint(1, 3)),
            "avg_client_aum": rng.choice([250000, 500000, 750000, 1000000, 1500000, 2000000, 5000000]),
            "fee_model": rng.choice(["fee_only", "fee_only", "fee_based", "commission_hybrid"]),
            "compliance_status": rng.choice(compliance_flags),
            "yoy_aum_growth_pct": round(rng.uniform(-5, 25), 1),
            "growth_trend": rng.choice(growth_trends),
            "social_presence": {
                "linkedin_followers": rng.randint(50, 5000),
                "has_podcast": rng.choice([True, False, False, False]),
                "conference_appearances_12mo": rng.randint(0, 8)
            },
            "firm_age_years": rng.randint(1, 35),
            "last_sec_filing_date": f"2026-{rng.randint(1,3):02d}-{rng.randint(1,28):02d}",
            "hiring_signals": rng.choice([
                "none", "none", "none",
                "posted_advisor_role", "posted_ops_role",
                "posted_multiple_roles"
            ])
        }
    }

# ─── CRM existing contacts (simulates ~15 records already in CRM) ───
CRM_DATABASE = {}

# Pre-populate with some "existing" CRM contacts
EXISTING_CRM = [
    {"firm_crd": "178234", "email": "mchen@horizonwealth.com", "name": "Michael Chen",
     "status": "prospect", "stage": "demo_scheduled", "owner": "nick.s@hazel.ai",
     "last_contacted": "2026-03-10", "notes": "Interested in tax planning. Demo next week."},
    {"firm_crd": "312456", "email": "dpark@pacificwm.com", "name": "David Park",
     "status": "prospect", "stage": "qualified", "owner": "austin.g@hazel.ai",
     "last_contacted": "2026-03-05", "notes": "Large firm, 8 advisors. Evaluating vs eMoney."},
    {"firm_crd": "301234", "email": "kobrien@harborviewcap.com", "name": "Kevin O'Brien",
     "status": "prospect", "stage": "cold_outreach", "owner": "nick.s@hazel.ai",
     "last_contacted": "2026-02-15", "notes": "No response to first sequence."},
    {"firm_crd": "334521", "email": "afoster@keystonewm.com", "name": "Amanda Foster",
     "status": "customer_trial", "stage": "active_trial", "owner": "system",
     "last_contacted": "2026-03-12", "notes": "Signed up for trial 3/10. Completed first tax plan."},
    {"firm_crd": "289103", "email": "ethompson@blueridgeadv.com", "name": "Emily Thompson",
     "status": "prospect", "stage": "nurture", "owner": "austin.g@hazel.ai",
     "last_contacted": "2026-01-20", "notes": "Liked conference demo but timing not right. Follow up Q2."},
    {"firm_crd": "267891", "email": "chuang@goldengatefin.com", "name": "Christopher Huang",
     "status": "prospect", "stage": "qualified", "owner": "nick.s@hazel.ai",
     "last_contacted": "2026-03-08", "notes": "Warm intro from existing client. Very interested."},
    {"firm_crd": "301567", "email": "rsharma@vistacapital.com", "name": "Ryan Sharma",
     "status": "customer", "stage": "active_customer", "owner": "system",
     "last_contacted": "2026-03-15", "notes": "Paying customer since Jan 2026. Using tax planning."},
    {"firm_crd": "345678", "email": "dlee@pinevalleywm.com", "name": "Daniel Lee",
     "status": "prospect", "stage": "demo_completed", "owner": "austin.g@hazel.ai",
     "last_contacted": "2026-03-11", "notes": "Demo went well. Needs compliance review."},
    {"firm_crd": "198234", "email": "jmartinez@summitfg.com", "name": "Jennifer Martinez",
     "status": "prospect", "stage": "cold_outreach", "owner": "nick.s@hazel.ai",
     "last_contacted": "2026-02-20", "notes": "Hybrid RIA. LPL advisor. Sent initial outreach."},
    {"firm_crd": "267345", "email": "dmehta@innovationwm.com", "name": "Douglas Mehta",
     "status": "prospect", "stage": "qualified", "owner": "austin.g@hazel.ai",
     "last_contacted": "2026-03-01", "notes": "365M AUM. Very interested in full platform."},
]

for c in EXISTING_CRM:
    CRM_DATABASE[c["firm_crd"]] = c

# Store for newly created contacts
CREATED_CONTACTS = {}

# ─── ENDPOINTS ───

@app.route("/api/v1/enrich", methods=["GET"])
def enrich():
    """Enrichment API: GET /api/v1/enrich?firm_crd=123456"""
    if not check_auth(request, ENRICH_TOKEN):
        return jsonify({"error": "unauthorized", "message": "Invalid or missing Bearer token. Use header: Authorization: Bearer advizorpro_key_hazel_2026"}), 401

    ok, retry_after = check_rate_limit("enrich")
    if not ok:
        return jsonify({"error": "rate_limited", "message": f"Rate limit exceeded. Max 20 req/min.", "retry_after_seconds": retry_after}), 429

    firm_crd = request.args.get("firm_crd")
    if not firm_crd:
        return jsonify({"error": "bad_request", "message": "Missing required parameter: firm_crd"}), 400

    # ~5% chance of 500 error (upstream flakiness)
    if random.random() < 0.05:
        return jsonify({"error": "internal_error", "message": "Upstream provider temporarily unavailable"}), 500

    # Unknown CRD returns empty
    try:
        crd_int = int(firm_crd)
    except ValueError:
        return jsonify({"error": "bad_request", "message": "firm_crd must be numeric"}), 400

    if crd_int == 0:
        return jsonify({"firm_crd": firm_crd, "enriched": False, "data": None}), 200

    # Simulate 200ms-500ms latency
    time.sleep(random.uniform(0.1, 0.3))

    return jsonify(generate_enrichment(firm_crd)), 200


@app.route("/api/v1/crm/contacts/search", methods=["GET"])
def crm_search():
    """CRM Search: GET /api/v1/crm/contacts/search?firm_crd=123456 OR ?email=x@y.com"""
    if not check_auth(request, CRM_TOKEN):
        return jsonify({"error": "unauthorized", "message": "Invalid or missing Bearer token. Use header: Authorization: Bearer crm_key_hazel_2026"}), 401

    ok, retry_after = check_rate_limit("crm_search")
    if not ok:
        return jsonify({"error": "rate_limited", "retry_after_seconds": retry_after}), 429

    firm_crd = request.args.get("firm_crd")
    email = request.args.get("email")

    if not firm_crd and not email:
        return jsonify({"error": "bad_request", "message": "Provide firm_crd or email parameter"}), 400

    results = []

    if firm_crd and firm_crd in CRM_DATABASE:
        results.append(CRM_DATABASE[firm_crd])
    if firm_crd and firm_crd in CREATED_CONTACTS:
        results.append(CREATED_CONTACTS[firm_crd])

    if email:
        for db in [CRM_DATABASE, CREATED_CONTACTS]:
            for key, contact in db.items():
                if contact.get("email", "").lower() == email.lower():
                    if contact not in results:
                        results.append(contact)

    return jsonify({"results": results, "total": len(results)}), 200


@app.route("/api/v1/crm/contacts", methods=["POST"])
def crm_create():
    """CRM Create/Update: POST /api/v1/crm/contacts"""
    if not check_auth(request, CRM_TOKEN):
        return jsonify({"error": "unauthorized", "message": "Invalid or missing Bearer token. Use header: Authorization: Bearer crm_key_hazel_2026"}), 401

    ok, retry_after = check_rate_limit("crm_write")
    if not ok:
        return jsonify({"error": "rate_limited", "message": f"Rate limit exceeded. Max 10 req/min.", "retry_after_seconds": retry_after}), 429

    data = request.get_json()
    if not data:
        return jsonify({"error": "bad_request", "message": "Request body must be JSON"}), 400

    required = ["name", "email", "firm_name", "firm_crd"]
    missing = [f for f in required if f not in data]
    if missing:
        return jsonify({"error": "bad_request", "message": f"Missing required fields: {', '.join(missing)}"}), 400

    firm_crd = str(data["firm_crd"])

    # Check for collision with existing CRM record
    if firm_crd in CRM_DATABASE:
        existing = CRM_DATABASE[firm_crd]
        return jsonify({
            "error": "conflict",
            "message": f"Contact already exists in CRM for firm_crd {firm_crd}",
            "existing_contact": existing,
            "suggestion": "Use PUT /api/v1/crm/contacts/{firm_crd} to update, or verify this is a new contact"
        }), 409

    # Create the contact
    contact = {
        "firm_crd": firm_crd,
        "name": data["name"],
        "email": data["email"],
        "firm_name": data["firm_name"],
        "status": data.get("status", "prospect"),
        "stage": data.get("stage", "new_lead"),
        "owner": data.get("owner", "unassigned"),
        "score": data.get("score"),
        "notes": data.get("notes", ""),
        "tags": data.get("tags", []),
        "created_at": "2026-03-20T10:00:00Z"
    }

    CREATED_CONTACTS[firm_crd] = contact
    return jsonify({"success": True, "contact": contact, "id": f"crm_{firm_crd}"}), 201


@app.route("/api/v1/crm/contacts/<firm_crd>", methods=["PUT"])
def crm_update(firm_crd):
    """CRM Update: PUT /api/v1/crm/contacts/{firm_crd}"""
    if not check_auth(request, CRM_TOKEN):
        return jsonify({"error": "unauthorized"}), 401

    ok, retry_after = check_rate_limit("crm_write")
    if not ok:
        return jsonify({"error": "rate_limited", "retry_after_seconds": retry_after}), 429

    data = request.get_json()
    if not data:
        return jsonify({"error": "bad_request", "message": "Request body must be JSON"}), 400

    # Find in either database
    existing = CRM_DATABASE.get(firm_crd) or CREATED_CONTACTS.get(firm_crd)
    if not existing:
        return jsonify({"error": "not_found", "message": f"No contact found for firm_crd {firm_crd}"}), 404

    # Update fields
    updatable = ["status", "stage", "owner", "score", "notes", "tags"]
    updated_fields = []
    for field in updatable:
        if field in data:
            existing[field] = data[field]
            updated_fields.append(field)

    return jsonify({"success": True, "contact": existing, "updated_fields": updated_fields}), 200


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "version": "1.0.0", "endpoints": [
        "GET  /api/v1/enrich?firm_crd={crd}",
        "GET  /api/v1/crm/contacts/search?firm_crd={crd}&email={email}",
        "POST /api/v1/crm/contacts",
        "PUT  /api/v1/crm/contacts/{firm_crd}",
    ]}), 200


if __name__ == "__main__":
    print("\n" + "="*60)
    print("  HAZEL GTM ENGINEER ASSESSMENT — MOCK API SERVER")
    print("="*60)
    print(f"\n  Base URL:  http://localhost:5001")
    print(f"\n  Enrichment API:")
    print(f"    Token:   Bearer advizorpro_key_hazel_2026")
    print(f"    GET      /api/v1/enrich?firm_crd={{crd}}")
    print(f"    Limit:   20 req/min")
    print(f"\n  CRM API:")
    print(f"    Token:   Bearer crm_key_hazel_2026")
    print(f"    GET      /api/v1/crm/contacts/search?firm_crd={{crd}}")
    print(f"    POST     /api/v1/crm/contacts")
    print(f"    PUT      /api/v1/crm/contacts/{{firm_crd}}")
    print(f"    Limit:   10 writes/min, 30 reads/min")
    print(f"\n  Health:    GET /health")
    print(f"\n  Pre-loaded CRM contacts: {len(CRM_DATABASE)}")
    print("="*60 + "\n")
    app.run(port=5001, debug=False)
