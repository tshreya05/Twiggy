"""Web accounts: POST /api/auth/signup, POST /api/auth/login, GET/PUT /api/me."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.tools import Diet
from app.services import auth

router = APIRouter(prefix="/api", tags=["account"])


class SignupRequest(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)
    name: str = Field(max_length=120)


class LoginRequest(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class TokenResponse(BaseModel):
    token: str


class Profile(BaseModel):
    name: str | None = None
    email: str | None = None  # read-only: ignored on PUT
    city: str
    address: str | None = None
    diet: Diet
    allergens: list[str] = Field(default_factory=list)
    default_budget_inr: int = Field(gt=0)


def to_profile(u: User) -> Profile:
    return Profile(name=u.name, email=u.email, city=u.city, address=u.address, diet=u.diet,
                   allergens=list(u.allergens or []), default_budget_inr=u.default_budget_inr)


@router.post("/auth/signup", response_model=TokenResponse)
def signup(body: SignupRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = auth.signup(db, email=body.email, password=body.password, name=body.name)
    return TokenResponse(token=auth.issue_token(user.id))


@router.post("/auth/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = auth.login(db, email=body.email, password=body.password)
    return TokenResponse(token=auth.issue_token(user.id))


@router.get("/me", response_model=Profile)
def get_me(user: User = Depends(current_user)) -> Profile:
    return to_profile(user)


@router.put("/me", response_model=Profile)
def put_me(body: Profile, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Profile:
    auth.update_profile(db, user, name=body.name, city=body.city, address=body.address, diet=body.diet,
                        allergens=body.allergens, budget=body.default_budget_inr)
    return to_profile(user)
