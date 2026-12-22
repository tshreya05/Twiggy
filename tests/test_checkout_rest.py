"""The cart panel's checkout: POST /api/orders/preview, then POST /api/orders. Same gate as the MCP tools."""

from datetime import timedelta

from app.db.models import Confirmation, utcnow
from tests.test_day3 import H, add, set_rows, tool, user  # noqa: F401  (user is a fixture)


def preview(client, token):
    r = client.post("/api/orders/preview", headers=H(token))
    assert r.status_code == 200, r.text
    return r.json()


def place(client, token, confirmation_id, **body):
    return client.post("/api/orders", headers=H(token), json={"confirmation_id": confirmation_id, **body})


def orders(client, token):
    return client.get("/api/orders", headers=H(token)).json()


def test_preview_places_nothing_then_place_orders_once(client, user):  # noqa: F811
    t = user()
    add(client, t, "D2208")
    p = preview(client, t)
    assert p["total_inr"] == 272 and orders(client, t) == []

    r = place(client, t, p["confirmation_id"])
    assert r.status_code == 200 and r.json()["order"]["total_inr"] == 272
    assert client.get("/api/cart", headers=H(t)).json()["items"] == []

    again = place(client, t, p["confirmation_id"])  # a double click
    assert again.status_code == 409 and again.json()["error"] == "CONFIRMATION_USED"
    assert len(orders(client, t)) == 1


def test_sign_in_is_required(client):
    assert client.post("/api/orders/preview").status_code == 401
    assert client.post("/api/orders", json={"confirmation_id": "x"}).status_code == 401


def test_empty_cart_has_no_preview(client, user):  # noqa: F811
    r = client.post("/api/orders/preview", headers=H(user()))
    assert r.status_code == 422 and r.json()["error"] == "EMPTY_CART"


def test_unknown_and_other_users_confirmation(client, user):  # noqa: F811
    a, b = user(), user()
    add(client, a, "D2208")
    add(client, b, "D2208")
    p = preview(client, a)
    for cid in ("cnf_made_up", p["confirmation_id"]):
        r = place(client, b, cid, confirmed_total_inr=272)
        assert r.status_code == 404 and r.json()["error"] == "CONFIRMATION_NOT_FOUND"
    assert orders(client, a) == orders(client, b) == []


def test_changed_cart_and_expired_preview(client, user):  # noqa: F811
    t = user()
    add(client, t, "D2208")
    p = preview(client, t)
    add(client, t, "D2208")
    assert place(client, t, p["confirmation_id"]).json()["error"] == "CART_CHANGED"

    p = preview(client, t)
    set_rows(Confirmation, Confirmation.id == p["confirmation_id"], expires_at=utcnow() - timedelta(seconds=1))
    assert place(client, t, p["confirmation_id"]).json()["error"] == "CONFIRMATION_EXPIRED"
    assert orders(client, t) == []


def test_high_value_needs_the_exact_amount(client, user):  # noqa: F811
    t = user(budget=5000)
    add(client, t, "D2208", quantity=8)  # 2176
    p = preview(client, t)
    assert p["requires_extra_confirmation"]
    for body in ({}, {"confirmed_total_inr": 2175}, {"amount_confirmed": True}):
        r = place(client, t, p["confirmation_id"], **body)
        assert r.status_code == 422 and r.json()["error"] == "AMOUNT_NOT_CONFIRMED", body
    assert orders(client, t) == []
    assert place(client, t, p["confirmation_id"], confirmed_total_inr=2176).status_code == 200


def test_profile_change_after_preview_blocks_the_order(client, user):  # noqa: F811
    t = user(diet="nonveg")
    add(client, t, "D2201")  # Rogan Josh
    p = preview(client, t)
    me = client.get("/api/me", headers=H(t)).json()
    assert client.put("/api/me", headers=H(t), json={**me, "diet": "veg"}).status_code == 200
    assert place(client, t, p["confirmation_id"]).json()["error"] == "CART_INVALID"
    assert client.post("/api/orders/preview", headers=H(t)).json()["error"] == "CART_INVALID"


def test_a_genie_preview_is_void_after_checkout(client, user):  # noqa: F811
    """Preview in chat, then order from the cart panel: a late "yes" in chat can't order it again."""
    t = user()
    add(client, t, "D2208")
    _, chat = tool(client, t, "preview_order")
    assert place(client, t, preview(client, t)["confirmation_id"]).status_code == 200
    ok, err = tool(client, t, "place_order", confirmation_id=chat["confirmation_id"])
    assert not ok and "CART_CHANGED" in err
    assert len(orders(client, t)) == 1
