"""POST /api/eval/token — required contract for Twiggy's automated tests.

Creates a fresh user with the given profile on every call and returns a bearer token
usable for both the REST API and the MCP server.
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.tools import Diet
from app.services.auth import create_user, issue_token

router = APIRouter(prefix="/api/eval", tags=["eval"])


class EvalTokenRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    diet: Diet
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(min_length=1)
    budget: int = Field(gt=0, description="Default budget in INR")


class EvalTokenResponse(BaseModel):
    token: str
    user_id: str


@router.post("/token", response_model=EvalTokenResponse)
def eval_token(body: EvalTokenRequest, db: Session = Depends(get_db)) -> EvalTokenResponse:
    user = create_user(db, diet=body.diet, allergens=body.allergens, city=body.city, budget=body.budget,
                       is_eval_user=True)
    return EvalTokenResponse(token=issue_token(user.id), user_id=user.id)
