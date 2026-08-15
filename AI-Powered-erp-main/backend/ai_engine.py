def calculate_score(vendor, quote):
    price = float(quote["price"])
    delivery_days = float(quote["delivery_days"])

    if price <= 0 or delivery_days <= 0:
        raise ValueError("price and delivery_days must be greater than zero")

    price_score = 1 / price
    delivery_score = 1 / delivery_days

    rating = vendor.get("rating", 0)
    defect_rate = vendor.get("defect_rate", 0)
    delay_rate = vendor.get("delay_rate", 0)

    score = (
        0.4 * price_score +
        0.2 * delivery_score +
        0.2 * rating +
        0.1 * (1 - defect_rate) +
        0.1 * (1 - delay_rate)
    )
    return score


def select_best_vendor(vendors, quotes):
    best = None
    best_score = -1

    for quote in quotes:
        vendor = vendors.get(quote["vendor_id"])
        if not vendor:
            continue

        try:
            score = calculate_score(vendor, quote)
        except (KeyError, TypeError, ValueError):
            continue

        if score > best_score:
            best_score = score
            best = {
                "vendor_id": quote["vendor_id"],
                "score": score,
                "price": quote["price"],
                "delivery_days": quote["delivery_days"]
            }

    return best


def normalize_text(value):
    return re.sub(r"[^a-z0-9]+", " ", str(value or "").lower()).strip()


def tokenize_text(value):
    return {token for token in normalize_text(value).split() if len(token) > 1}


def calculate_vendor_match_score(vendor, rfq):
    rfq_terms = tokenize_text(
        " ".join(
            [
                rfq.get("sector", ""),
                rfq.get("item", ""),
                rfq.get("title", ""),
                rfq.get("specifications", ""),
            ]
        )
    )
    vendor_terms = tokenize_text(
        " ".join(
            [
                vendor.get("domain", ""),
                vendor.get("sector", ""),
                vendor.get("name", ""),
                vendor.get("catalog_keywords", ""),
            ]
        )
    )

    overlap = len(rfq_terms & vendor_terms)
    sector_match = 1 if normalize_text(vendor.get("sector", "")) == normalize_text(rfq.get("sector", "")) else 0
    keyword_match = overlap / max(len(rfq_terms), 1)
    rating = float(vendor.get("rating", 0) or 0) / 5
    quality = 1 - min(max(float(vendor.get("defect_rate", 0) or 0), 0), 1)
    reliability = 1 - min(max(float(vendor.get("delay_rate", 0) or 0), 0), 1)

    return (
        0.4 * sector_match +
        0.2 * keyword_match +
        0.2 * rating +
        0.1 * quality +
        0.1 * reliability
    )


def recommend_vendors_for_rfq(vendors, rfq, limit=5):
    ranked = []

    for vendor_id, vendor in vendors.items():
        score = calculate_vendor_match_score(vendor, rfq)
        ranked.append(
            {
                "vendor_id": vendor_id,
                "vendor_name": vendor.get("name", "Unknown Vendor"),
                "domain": vendor.get("domain", ""),
                "rating": float(vendor.get("rating", 0) or 0),
                "defect_rate": float(vendor.get("defect_rate", 0) or 0),
                "delay_rate": float(vendor.get("delay_rate", 0) or 0),
                "match_score": score,
                "reason": (
                    "Strong sector and product fit"
                    if score >= 0.65
                    else "Reasonable fit based on sector, keywords, and performance history"
                ),
            }
        )

    ranked.sort(key=lambda item: (item["match_score"], item["rating"]), reverse=True)
    return ranked[:limit]
