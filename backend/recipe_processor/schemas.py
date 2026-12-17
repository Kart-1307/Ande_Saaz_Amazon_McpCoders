"""Pydantic schemas for Andaaz Se structured recipe extraction and validation."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


class Ingredient(BaseModel):
    """A single ingredient preserving spoken vague quantities verbatim."""

    name: str = Field(..., description="Ingredient name, e.g. 'Ghee' or 'Grated carrots'")
    spokenQuantity: str = Field(
        ...,
        description="Exact spoken phrase ('some', 'a little', 'konjam') or 'not specified'",
    )
    isVague: bool = Field(
        ...,
        description="True when no exact numeric unit was spoken by the speaker",
    )
    provenance: Literal["explicit", "ai_organized"] = Field(
        default="explicit",
        description="Whether the ingredient was explicitly spoken or organized by AI",
    )


class RecipeStep(BaseModel):
    """An ordered cooking step with sensory cues and optional spoken timing."""

    stepNumber: int = Field(..., ge=1, description="1-based sequential step number")
    instruction: str = Field(
        ..., description="Clear beginner-friendly step faithful to the transcript"
    )
    sensoryCues: list[str] = Field(
        default_factory=list,
        description="Visual, aroma, sound, or texture cues spoken by the cook",
    )
    explicitTiming: Optional[str] = Field(
        default=None,
        description="Spoken timing phrase (e.g. 'a few minutes (approx)') or null if unstated",
    )
    provenance: Literal["explicit", "ai_organized"] = Field(
        default="explicit",
        description="explicit if grounded directly in speech; ai_organized if grouped/reordered",
    )


class CulturalExpression(BaseModel):
    """A traditional cooking idiom or regional term paired with beginner meaning."""

    phrase: str = Field(..., description="Spoken idiom or regional expression verbatim")
    meaning: str = Field(..., description="Beginner-friendly explanation of what to look/smell for")


class BilingualGloss(BaseModel):
    """Regional script excerpt paired with its English culinary translation."""

    originalPhrase: str = Field(..., description="Native Tamil/Hindi/regional phrase verbatim")
    englishMeaning: str = Field(..., description="Faithful English culinary translation")
    language: Optional[str] = Field(default=None, description="Language tag such as ta-IN or hi-IN")


class StructuredRecipe(BaseModel):
    """Complete anti-hallucination recipe payload stored in DynamoDB."""

    dishName: str = Field(..., description="Dish name (or '<Dish> (Inferred from ingredients)')")
    summary: str = Field(..., description="Concise 1-2 sentence summary grounded in transcript")
    ingredients: list[Ingredient] = Field(default_factory=list)
    steps: list[RecipeStep] = Field(default_factory=list)
    culturalExpressions: list[CulturalExpression] = Field(default_factory=list)
    bilingualGlosses: list[BilingualGloss] = Field(
        default_factory=list,
        description="Optional regional-script phrases paired with English meanings for ta-IN/hi-IN/auto",
    )
    aiOrganizedNotes: list[str] = Field(
        default_factory=list,
        description="Transparent notes on how AI structured continuous speech",
    )
    missingInformation: list[str] = Field(
        default_factory=list,
        description="Explicit list of unstated quantities, heat levels, timings, or implied items",
    )
