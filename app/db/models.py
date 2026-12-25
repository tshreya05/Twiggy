"""Database schema.

Ownership rule: every cart, confirmation and order row carries a user_id, and every
service function that reads them filters by the authenticated user's id.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _uuid() -> str:
    return uuid.uuid4().hex


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


DIETS = ("veg", "jain", "eggetarian", "nonveg")
VEG_TYPES = ("veg", "egg", "nonveg")
ORDER_STATUSES = ("PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    name: Mapped[str | None] = mapped_column(String(120))
    address: Mapped[str | None] = mapped_column(String(500))
    city: Mapped[str] = mapped_column(String(80))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    diet: Mapped[str] = mapped_column(String(16))  # one of DIETS
    allergens: Mapped[list[str]] = mapped_column(JSON, default=list)  # lowercase
    default_budget_inr: Mapped[int] = mapped_column(Integer)
    is_eval_user: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Person(Base):
    """Someone the account orders for (see services/people.py). The active one's details are also on the User row."""

    __tablename__ = "people"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(60))
    is_me: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    city: Mapped[str] = mapped_column(String(80))
    address: Mapped[str | None] = mapped_column(String(500))
    diet: Mapped[str] = mapped_column(String(16))
    allergens: Mapped[list[str]] = mapped_column(JSON, default=list)
    default_budget_inr: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Restaurant(Base):
    __tablename__ = "restaurants"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    cuisine: Mapped[str] = mapped_column(String(80), index=True)
    city: Mapped[str] = mapped_column(String(80), index=True)
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    rating: Mapped[float] = mapped_column(Float)
    # The dataset has no restaurant prep time; the loader sets the median of its dishes' prep_minutes.
    prep_time_min: Mapped[int] = mapped_column(Integer)
    open: Mapped[bool] = mapped_column(Boolean, default=True)  # dataset is_open; closed never takes orders
    open_hours: Mapped[str] = mapped_column(String(32), default="")  # e.g. "10:00-23:00"; shown, not enforced
    price_band: Mapped[int] = mapped_column(Integer, default=2)  # 1 (cheap) to 4
    # Untrusted text supplied by the restaurant. Stored and returned as data only.
    description: Mapped[str] = mapped_column(Text, default="")

    dishes: Mapped[list["Dish"]] = relationship(back_populates="restaurant")


class Dish(Base):
    __tablename__ = "dishes"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    restaurant_id: Mapped[str] = mapped_column(ForeignKey("restaurants.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    cuisine: Mapped[str] = mapped_column(String(80))
    veg_type: Mapped[str] = mapped_column(String(8))  # one of VEG_TYPES, straight from the dataset
    veg: Mapped[bool] = mapped_column(Boolean)  # veg_type == "veg"
    jain_friendly: Mapped[bool] = mapped_column(Boolean)
    spice_level: Mapped[int] = mapped_column(Integer)  # 0-5
    allergens: Mapped[list[str]] = mapped_column(JSON, default=list)  # lowercase
    price_inr: Mapped[int] = mapped_column(Integer)
    prep_time_min: Mapped[int] = mapped_column(Integer)
    rating: Mapped[float] = mapped_column(Float)

    restaurant: Mapped[Restaurant] = relationship(back_populates="dishes")


class Cart(Base):
    """One active cart per user. Cart state lives here, not in chat history."""

    __tablename__ = "carts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), unique=True, index=True)
    restaurant_id: Mapped[str | None] = mapped_column(ForeignKey("restaurants.id"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    items: Mapped[list["CartItem"]] = relationship(
        back_populates="cart", cascade="all, delete-orphan", order_by="CartItem.dish_id"
    )


class CartItem(Base):
    __tablename__ = "cart_items"
    __table_args__ = (UniqueConstraint("cart_id", "dish_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cart_id: Mapped[str] = mapped_column(ForeignKey("carts.id"), index=True)
    dish_id: Mapped[str] = mapped_column(ForeignKey("dishes.id"))
    quantity: Mapped[int] = mapped_column(Integer)

    cart: Mapped[Cart] = relationship(back_populates="items")
    dish: Mapped[Dish] = relationship()


class Confirmation(Base):
    """Issued by preview_order; consumed once by place_order.

    Bound to the user, to a hash of the exact cart contents, and to an expiry time.
    """

    __tablename__ = "confirmations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    cart_hash: Mapped[str] = mapped_column(String(64))
    total_inr: Mapped[int] = mapped_column(Integer)
    high_value: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    restaurant_id: Mapped[str] = mapped_column(ForeignKey("restaurants.id"))
    confirmation_id: Mapped[str] = mapped_column(ForeignKey("confirmations.id"), unique=True)
    status: Mapped[str] = mapped_column(String(24), default="PLACED")
    items: Mapped[list[dict]] = mapped_column(JSON)  # snapshot: dish_id, name, qty, unit_price_inr
    total_inr: Mapped[int] = mapped_column(Integer)
    eta_min: Mapped[int] = mapped_column(Integer)
    delivery_address: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    events: Mapped[list["OrderEvent"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", order_by="OrderEvent.id"
    )


class OrderPerson(Base):
    """Who an order was for, when not the account holder. The name is a copy, so it outlives the person's row."""

    __tablename__ = "order_people"

    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    person_id: Mapped[str] = mapped_column(String(32), index=True)
    name: Mapped[str] = mapped_column(String(60))


class OrderEvent(Base):
    __tablename__ = "order_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    status: Mapped[str] = mapped_column(String(24))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    order: Mapped[Order] = relationship(back_populates="events")


class VoiceClip(Base):
    """One recording sent to speech-to-text. Only the count is kept, for the limits; never the audio or text."""

    __tablename__ = "voice_clips"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class SpokenReply(Base):
    """One reply read aloud by text-to-speech. Like VoiceClip, only the count is kept."""

    __tablename__ = "spoken_replies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class LoginAttempt(Base):
    """A login that hasn't succeeded, for the limit in services/auth.py. `key` is a keyed hash of the email typed."""

    __tablename__ = "login_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class Conversation(Base):
    """A Genie chat. `contents` is the model-facing history (Gemini format); `state` holds what the code
    needs to enforce confirmation: the turn counter and the preview the user was last shown."""

    __tablename__ = "conversations"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    contents: Mapped[list[dict]] = mapped_column(JSON, default=list)
    state: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
