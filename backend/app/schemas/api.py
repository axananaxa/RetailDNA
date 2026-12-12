"""Pydantic schemas for the stable parts of the API contract.

Nested analytical payloads (model report, outlet profile) are validated at
the top level; their inner structure is documented in docs/API_CONTRACT.md.
"""
from __future__ import annotations

from typing import Generic, Literal, Optional, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")
Risk = Literal["low", "medium", "high"]


class Paged(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class Recommendation(BaseModel):
    rank: int
    rep_id: str
    rep_name: Optional[str]
    outlet_id: str
    outlet_type: str
    district: Optional[str]
    locality: Optional[str]
    is_new_outlet: bool
    sku_id: str
    sku_name: str
    group: str
    units: float
    amount_kzt: float
    kg: float
    price_kzt: float
    min_pack: int
    packs_2m: float
    p_pack: Optional[float]
    expected_value_kzt: float
    risk: Risk
    category: str
    category_label: Optional[str]
    reason: str
    drivers: list[str]


class PlanRow(BaseModel):
    rep_id: str
    outlet_id: str
    outlet_type: Optional[str]
    sku_id: str
    sku_name: Optional[str]
    group: Optional[str]
    action: Literal["current", "new", "do_not_sell", "verify"]
    units: Optional[float]
    amount_kzt: Optional[float]
    kg: Optional[float]
    reason: str
    risk: Optional[Risk]
    last_shipment: Optional[str]
    n_shipments: Optional[int]


class OutletRow(BaseModel):
    outlet_id: str
    type: str
    district: str
    locality: str
    area_m2: Optional[float]
    checkouts: Optional[float]
    is_key_account: bool
    opened_at: Optional[str]
    is_new: bool
    rep_id: str
    rep_name: Optional[str]
    supervisor_id: Optional[str]
    n_skus: int
    units_month: float
    amount_month: float
    kg_month: float
    top_group: Optional[str]
    potential_amount: float
    n_opportunities: int
    n_dns: int


class ProductRow(BaseModel):
    sku_id: str
    name: str
    group: str
    price_kzt: float
    weight_kg: float
    min_pack: int
    n_outlets: int
    coverage: float
    units_month: float
    amount_month: float
    avg_units_per_outlet: Optional[float]
    potential_outlets: int
    potential_amount: float
    n_dns: int
    val_n: int
    val_logmae: Optional[float]
    trend: list[float]


class RepRow(BaseModel):
    rep_id: str
    rep_name: str
    supervisor_id: str
    n_outlets: int
    current_units: float
    current_amount: float
    current_kg: float
    n_new: int
    new_units: float
    new_amount: float
    new_kg: float
    n_dns: int
    n_verify: int
    risk: dict[str, int]


class SimulateRequest(BaseModel):
    outlet_id: str = Field(..., min_length=1, max_length=20)
    sku_ids: list[str] = Field(..., min_length=1, max_length=15)
