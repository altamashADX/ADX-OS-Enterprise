"""Decimal-exact ADG estimation, BOQ, margin, discount, and GST calculation engine."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

_CENT = Decimal("0.01")
_HUNDRED = Decimal("100")


def q2(value: Decimal | int | float | str) -> Decimal:
    """Quantize a monetary amount cleanly to 2 decimal places using ROUND_HALF_UP."""
    return Decimal(str(value)).quantize(_CENT, rounding=ROUND_HALF_UP)


def q3(value: Decimal | int | float | str) -> Decimal:
    """Quantize a measurement/quantity cleanly to 3 decimal places."""
    return Decimal(str(value)).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)


@dataclass(frozen=True, slots=True)
class BoqLineInput:
    description: str
    category: str
    unit: str
    quantity: Decimal
    material_rate: Decimal = Decimal("0.00")
    labour_rate: Decimal = Decimal("0.00")
    unit_rate: Decimal | None = None
    length_val: Decimal | None = None
    width_val: Decimal | None = None
    item_code: str | None = None
    specification: str | None = None


@dataclass(frozen=True, slots=True)
class ComputedBoqLine:
    effective_quantity: Decimal
    material_rate: Decimal
    labour_rate: Decimal
    unit_rate: Decimal
    line_total: Decimal


@dataclass(frozen=True, slots=True)
class QuotationCostSummary:
    subtotal: Decimal
    manufacturing_cost: Decimal
    installation_cost: Decimal
    transport_cost: Decimal
    subcontractor_cost: Decimal
    base_cost: Decimal
    overhead_amount: Decimal
    contingency_amount: Decimal
    cost_with_loads: Decimal
    margin_amount: Decimal
    discount_amount: Decimal
    taxable_total: Decimal
    gst_amount: Decimal
    cgst_amount: Decimal
    sgst_amount: Decimal
    igst_amount: Decimal
    tax_mode: str
    is_tax_inclusive: bool
    grand_total: Decimal


def compute_boq_line(line: BoqLineInput) -> ComputedBoqLine:
    """Compute effective quantity, unit rate, and line total deterministically."""
    if line.quantity <= 0:
        raise ValueError("BOQ line quantity must be greater than zero.")
    mat_rate = q2(line.material_rate)
    lab_rate = q2(line.labour_rate)
    if mat_rate < 0 or lab_rate < 0:
        raise ValueError("Material and labour rates cannot be negative.")

    if line.length_val is not None and line.width_val is not None:
        if line.length_val <= 0 or line.width_val <= 0:
            raise ValueError("Dimensions (length and width) must be positive when supplied.")
        eff_qty = q3(Decimal(line.length_val) * Decimal(line.width_val) * Decimal(line.quantity))
    else:
        eff_qty = q3(line.quantity)

    resolved_unit_rate = (
        q2(line.unit_rate)
        if line.unit_rate is not None
        else q2(mat_rate + lab_rate)
    )
    if resolved_unit_rate < 0:
        raise ValueError("Unit rate cannot be negative.")

    line_total = q2(eff_qty * resolved_unit_rate)
    return ComputedBoqLine(
        effective_quantity=eff_qty,
        material_rate=mat_rate,
        labour_rate=lab_rate,
        unit_rate=resolved_unit_rate,
        line_total=line_total,
    )


def compute_quotation_totals(
    *,
    lines: list[ComputedBoqLine],
    manufacturing_cost: Decimal = Decimal("0.00"),
    installation_cost: Decimal = Decimal("0.00"),
    transport_cost: Decimal = Decimal("0.00"),
    subcontractor_cost: Decimal = Decimal("0.00"),
    overhead_pct: Decimal = Decimal("0.00"),
    contingency_pct: Decimal = Decimal("0.00"),
    margin_pct: Decimal = Decimal("0.00"),
    discount_amount: Decimal = Decimal("0.00"),
    gst_pct: Decimal = Decimal("18.00"),
    tax_mode: str = "intra_state",
    is_tax_inclusive: bool = False,
) -> QuotationCostSummary:
    """Compute complete ADG commercial quotation totals with CGST/SGST/IGST & inclusive support."""
    if tax_mode not in {"intra_state", "inter_state"}:
        raise ValueError("tax_mode must be 'intra_state' (CGST+SGST) or 'inter_state' (IGST).")

    subtotal = q2(sum((item.line_total for item in lines), Decimal("0.00")))
    mfg = q2(manufacturing_cost)
    inst = q2(installation_cost)
    trans = q2(transport_cost)
    sub = q2(subcontractor_cost)
    disc = q2(discount_amount)
    gst_rate = Decimal(gst_pct)

    for val, label in (
        (mfg, "manufacturing_cost"),
        (inst, "installation_cost"),
        (trans, "transport_cost"),
        (sub, "subcontractor_cost"),
        (disc, "discount_amount"),
        (overhead_pct, "overhead_pct"),
        (contingency_pct, "contingency_pct"),
        (margin_pct, "margin_pct"),
        (gst_rate, "gst_pct"),
    ):
        if Decimal(val) < 0:
            raise ValueError(f"{label} cannot be negative.")

    base_cost = q2(subtotal + mfg + inst + trans + sub)
    overhead_amt = q2(base_cost * Decimal(overhead_pct) / _HUNDRED)
    contingency_amt = q2(base_cost * Decimal(contingency_pct) / _HUNDRED)
    cost_with_loads = q2(base_cost + overhead_amt + contingency_amt)
    margin_amt = q2(cost_with_loads * Decimal(margin_pct) / _HUNDRED)
    gross_before_discount = q2(cost_with_loads + margin_amt)

    if disc > gross_before_discount:
        raise ValueError("Discount amount cannot exceed gross quotation value before GST.")

    net_after_discount = q2(gross_before_discount - disc)

    if is_tax_inclusive and gst_rate > 0:
        taxable_total = q2(net_after_discount / (Decimal("1") + (gst_rate / _HUNDRED)))
        gst_amt = q2(net_after_discount - taxable_total)
        grand_total = net_after_discount
    else:
        taxable_total = net_after_discount
        gst_amt = q2(taxable_total * gst_rate / _HUNDRED)
        grand_total = q2(taxable_total + gst_amt)

    if tax_mode == "intra_state":
        cgst_amt = q2(gst_amt / Decimal("2"))
        sgst_amt = q2(gst_amt - cgst_amt)
        igst_amt = Decimal("0.00")
    else:
        cgst_amt = Decimal("0.00")
        sgst_amt = Decimal("0.00")
        igst_amt = gst_amt

    return QuotationCostSummary(
        subtotal=subtotal,
        manufacturing_cost=mfg,
        installation_cost=inst,
        transport_cost=trans,
        subcontractor_cost=sub,
        base_cost=base_cost,
        overhead_amount=overhead_amt,
        contingency_amount=contingency_amt,
        cost_with_loads=cost_with_loads,
        margin_amount=margin_amt,
        discount_amount=disc,
        taxable_total=taxable_total,
        gst_amount=gst_amt,
        cgst_amount=cgst_amt,
        sgst_amount=sgst_amt,
        igst_amount=igst_amt,
        tax_mode=tax_mode,
        is_tax_inclusive=is_tax_inclusive,
        grand_total=grand_total,
    )
