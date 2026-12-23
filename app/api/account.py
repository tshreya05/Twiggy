"""Web accounts: POST /api/auth/signup, POST /api/auth/login, GET/PUT /api/me, and /api/people: who to order for.

/api/me is the profile in use now: the account holder's, or that of the person being ordered for."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.tools import Diet
from app.services import auth, people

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
    person_id: str | None = None  # "me" or a saved person. On PUT: refused if someone else is active by now
    ordering_for: str | None = None  # their name; null for the account holder. Read-only


class NewPerson(BaseModel):
    """Every field is required, so nobody's allergies are ever assumed."""

    name: str = Field(max_length=60)
    city: str
    address: str = Field(max_length=500)
    diet: Diet
    allergens: list[str]
    default_budget_inr: int = Field(gt=0)


class PersonOut(BaseModel):
    person_id: str
    name: str
    city: str
    is_active: bool


def to_profile(db: Session, u: User) -> Profile:
    p = people.active(db, u)
    return Profile(name=u.name, email=u.email, city=u.city, address=u.address, diet=u.diet,
                   allergens=list(u.allergens or []), default_budget_inr=u.default_budget_inr,
                   person_id=p.id if p else people.ME, ordering_for=p.name if p else None)


@router.post("/auth/signup", response_model=TokenResponse)
def signup(body: SignupRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = auth.signup(db, email=body.email, password=body.password, name=body.name)
    return TokenResponse(token=auth.issue_token(user.id))


@router.post("/auth/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = auth.login(db, email=body.email, password=body.password)
    return TokenResponse(token=auth.issue_token(user.id))


@router.get("/me", response_model=Profile)
def get_me(user: User = Depends(current_user), db: Session = Depends(get_db)) -> Profile:
    return to_profile(db, user)


@router.put("/me", response_model=Profile)
def put_me(body: Profile, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Profile:
    auth.update_profile(db, user, name=body.name, city=body.city, address=body.address, diet=body.diet,
                        allergens=body.allergens, budget=body.default_budget_inr, person_id=body.person_id)
    return to_profile(db, user)


def _people(db: Session, user: User) -> list[PersonOut]:
    saved = people.rows(db, user)
    if not saved:
        return [PersonOut(person_id=people.ME, name="Me", city=user.city, is_active=True)]
    return [PersonOut(person_id=people.ME if p.is_me else p.id, name=p.name, city=p.city, is_active=p.is_active)
            for p in saved]


@router.get("/people", response_model=list[PersonOut])
def list_people(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[PersonOut]:
    return _people(db, user)


@router.post("/people", response_model=Profile, status_code=201)
def add_person(body: NewPerson, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Profile:
    """Save someone else and start ordering for them. Empties the cart."""
    people.add(db, user, name=body.name, city=body.city, address=body.address, diet=body.diet,
               allergens=body.allergens, budget=body.default_budget_inr)
    return to_profile(db, user)


@router.post("/people/{person_id}/select", response_model=Profile)
def select_person(person_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Profile:
    """Order for this person from now on. Empties the cart when it is a change."""
    people.switch(db, user, person_id)
    return to_profile(db, user)


@router.delete("/people/{person_id}", response_model=Profile)
def remove_person(person_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Profile:
    people.remove(db, user, person_id)
    return to_profile(db, user)
