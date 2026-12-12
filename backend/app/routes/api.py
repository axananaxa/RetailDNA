"""HTTP routes. Thin layer: validation + delegation to services."""
from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response

from backend.app.schemas.api import OutletRow, Paged, ProductRow, RepRow, SimulateRequest
from backend.app.services import forecast as fc
from backend.app.services import outlets as outs
from backend.app.services import overview as ov
from backend.app.services import products as prods
from backend.app.services import reps as rp
from backend.app.services.store import get_store

router = APIRouter(prefix="/api")


def _404(what: str):
    raise HTTPException(status_code=404, detail=f"{what} не найден(а)")


@router.get("/health")
def health():
    s = get_store()
    return {"status": "ok", "artifacts": True, "generated_at": s.meta.get("generated_at")}


@router.get("/meta")
def meta():
    return ov.meta(get_store())


@router.get("/overview")
def overview():
    return ov.overview(get_store())


@router.get("/outlets/filters")
def outlet_filters():
    return outs.filters(get_store())


@router.get("/outlets", response_model=Paged[OutletRow])
def outlets(search: Optional[str] = Query(None, max_length=50), type: Optional[str] = None,
            district: Optional[str] = None, locality: Optional[str] = None, rep_id: Optional[str] = None,
            supervisor_id: Optional[str] = None, key_account: Optional[int] = Query(None, ge=0, le=1),
            is_new: Optional[int] = Query(None, ge=0, le=1), group: Optional[str] = None,
            sort: str = "amount_month", order: Literal["asc", "desc"] = "desc",
            page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=200)):
    return outs.list_outlets(get_store(), search, type, district, locality, rep_id, supervisor_id, key_account,
                             is_new, group, sort, order, page, page_size)


@router.get("/outlets/{outlet_id}")
def outlet(outlet_id: str):
    r = outs.outlet_profile(get_store(), outlet_id)
    return r if r is not None else _404("Точка")


@router.get("/products", response_model=list[ProductRow])
def products():
    return prods.list_products(get_store())


@router.get("/products/{sku_id}")
def product(sku_id: str):
    r = prods.product_detail(get_store(), sku_id)
    return r if r is not None else _404("Товар")


@router.get("/segments/{sku_id}")
def segments(sku_id: str):
    r = prods.segments(get_store(), sku_id)
    return r if r is not None else _404("Товар")


@router.get("/forecast")
def forecast(outlet_id: str = Query(..., max_length=20), sku_id: str = Query(..., max_length=10)):
    r = fc.forecast(get_store(), outlet_id, sku_id)
    return r if r is not None else _404("Пара «точка × товар»")


@router.post("/simulate")
def simulate(req: SimulateRequest):
    r = fc.simulate(get_store(), req.outlet_id, req.sku_ids)
    return r if r is not None else _404("Точка")


@router.get("/reps", response_model=list[RepRow])
def reps():
    return rp.list_reps(get_store())


@router.get("/reps/{rep_id}")
def rep(rep_id: str):
    r = rp.rep_detail(get_store(), rep_id)
    return r if r is not None else _404("ТП")


@router.get("/reps/{rep_id}/export.csv")
def rep_export(rep_id: str):
    s = get_store()
    if rep_id not in set(s.reps["rep_id"]):
        _404("ТП")
    return Response(content=rp.rep_csv(s, rep_id), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="plan_{rep_id}.csv"'})


@router.get("/risk")
def risk(kind: Literal["do_not_sell", "verify", "pack_risk", "low_demand"] = "do_not_sell",
         page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=200)):
    return rp.risk_view(get_store(), kind, page, page_size)


@router.get("/model")
def model():
    return get_store().report


@router.get("/supervisors")
def supervisors():
    return rp.list_supervisors(get_store())


@router.get("/supervisors/{sv}")
def supervisor(sv: str):
    r = rp.supervisor_detail(get_store(), sv)
    return r if r is not None else _404("Супервайзер")
