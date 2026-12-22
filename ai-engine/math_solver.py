"""
Symbolic Math, Algebra, Sequences, Number Theory, Geometry & Unit Solver
for Playard Game AI. Computes exact results + step-by-step verification proofs.
"""
import ast
import datetime
import math
import operator
import re
from typing import Any, Dict, List, Optional, Tuple, Union
from zoneinfo import ZoneInfo

from language_nlu import normalize_text

SAFE_BIN_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
SAFE_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}
SAFE_FUNCS = {
    "sqrt": math.sqrt,
    "abs": abs,
    "round": round,
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
    "log": math.log10,
    "ln": math.log,
    "factorial": math.factorial,
}

ET_ONES = {
    "null": 0, "üks": 1, "kaks": 2, "kolm": 3, "neli": 4, "viis": 5,
    "kuus": 6, "seitse": 7, "kaheksa": 8, "üheksa": 9, "kümme": 10,
    "üksteist": 11, "kaksteist": 12, "kolmteist": 13, "neliteist": 14,
    "viisteist": 15, "kuusteist": 16, "seitseteist": 17, "kaheksateist": 18,
    "üheksateist": 19, "kakskümmend": 20, "kolmkümmend": 30,
    "nelikümmend": 40, "viiskümmend": 50, "kuuskümmend": 60,
    "seitsekümmend": 70, "kaheksakümmend": 80, "üheksakümmend": 90,
    "sada": 100, "tuhat": 1000,
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
    "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50,
    "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
    "hundred": 100, "thousand": 1000,
}


def fmt_num(val: Union[int, float]) -> str:
    if isinstance(val, bool):
        return str(val)
    if isinstance(val, int):
        return str(val)
    if abs(val - round(val)) < 1e-9 and abs(val) < 1e15:
        return str(int(round(val)))
    return f"{val:.8g}"


def replace_number_words(text: str) -> str:
    # Handle common compound tens+ones like "kakskümmend kolm" or "twenty five"
    toks = text.split()
    out: List[str] = []
    i = 0
    while i < len(toks):
        w = toks[i].strip(",.?!")
        if w in ET_ONES:
            val = ET_ONES[w]
            if val in (20, 30, 40, 50, 60, 70, 80, 90) and i + 1 < len(toks):
                nxt = toks[i + 1].strip(",.?!")
                if nxt in ET_ONES and 1 <= ET_ONES[nxt] <= 9:
                    out.append(str(val + ET_ONES[nxt]))
                    i += 2
                    continue
            out.append(str(val))
        else:
            out.append(toks[i])
        i += 1
    return " ".join(out)


def _safe_eval_node(node: ast.AST) -> Union[int, float]:
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.Name):
        if node.id == "pi":
            return math.pi
        if node.id == "e":
            return math.e
        raise ValueError("Unknown name")
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in SAFE_FUNCS:
        args = [_safe_eval_node(a) for a in node.args]
        if node.func.id == "factorial":
            n = int(args[0])
            if n < 0 or n > 100 or n != args[0]:
                raise ValueError("Factorial range")
            return math.factorial(n)
        return SAFE_FUNCS[node.func.id](*args)
    if isinstance(node, ast.BinOp) and type(node.op) in SAFE_BIN_OPS:
        left = _safe_eval_node(node.left)
        right = _safe_eval_node(node.right)
        if isinstance(node.op, ast.Pow) and abs(right) > 30:
            raise ValueError("Exponent too large")
        if isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)) and right == 0:
            raise ZeroDivisionError("Zero division")
        if isinstance(node.op, ast.Div) and isinstance(left, int) and isinstance(right, int) and left % right == 0:
            return left // right
        return SAFE_BIN_OPS[type(node.op)](left, right)
    if isinstance(node, ast.UnaryOp) and type(node.op) in SAFE_UNARY_OPS:
        return SAFE_UNARY_OPS[type(node.op)](_safe_eval_node(node.operand))
    raise ValueError("Unsupported AST node")


def safe_eval_expr(expr: str) -> Union[int, float]:
    tree = ast.parse(expr, mode="eval")
    return _safe_eval_node(tree.body)


def _is_prime(n: int) -> bool:
    if n < 2:
        return False
    if n in (2, 3):
        return True
    if n % 2 == 0 or n % 3 == 0:
        return False
    i = 5
    while i * i <= n:
        if n % i == 0 or n % (i + 2) == 0:
            return False
        i += 6
    return True


def _factorize(n: int) -> List[int]:
    factors: List[int] = []
    d = 2
    while d * d <= n and len(factors) < 64:
        while n % d == 0:
            factors.append(d)
            n //= d
        d = 3 if d == 2 else d + 2
    if n > 1:
        factors.append(n)
    return factors


def _solve_sequence(nums: List[float], is_et: bool) -> Optional[Dict[str, Any]]:
    if len(nums) < 3:
        return None
    disp = [fmt_num(x) for x in nums]

    # 1. Arithmetic progression
    diffs = [nums[i + 1] - nums[i] for i in range(len(nums) - 1)]
    if all(abs(d - diffs[0]) < 1e-9 for d in diffs):
        step = diffs[0]
        n1, n2 = nums[-1] + step, nums[-1] + 2 * step
        rule = f"iga järgmine arv suureneb **{fmt_num(step)}** võrra" if is_et else f"each term changes by **{fmt_num(step)}**"
        reply = (
            f"Jadas `{' , '.join(disp)}` {rule}.\n"
            f"- Järgmine arv on **{fmt_num(n1)}** (ning ülejärgmine **{fmt_num(n2)}**)."
            if is_et
            else f"In sequence `{', '.join(disp)}`, {rule}.\n- Next term is **{fmt_num(n1)}** (followed by **{fmt_num(n2)}**)."
        )
        return {
            "tool": "math_sequence",
            "summary": f"Sequence +{fmt_num(step)} -> {fmt_num(n1)}",
            "thought": f"2. Analüüsin jada vahesid: vahe on konstantne ({fmt_num(step)}). Järgmine liige = {fmt_num(n1)}.",
            "reply": reply,
            "value": n1,
            "verify_check": f"{fmt_num(nums[-1])} + {fmt_num(step)} = {fmt_num(n1)}",
        }

    # 2. Geometric progression
    if all(abs(x) > 1e-9 for x in nums[:-1]):
        ratios = [nums[i + 1] / nums[i] for i in range(len(nums) - 1)]
        if all(abs(r - ratios[0]) < 1e-7 for r in ratios):
            r = ratios[0]
            n1, n2 = nums[-1] * r, nums[-1] * r * r
            reply = (
                f"Jadas `{', '.join(disp)}` korrutatakse iga eelnev arv teguriga **{fmt_num(r)}**.\n"
                f"- Järgmine arv on **{fmt_num(n1)}** (ning ülejärgmine **{fmt_num(n2)}**)."
                if is_et
                else f"In sequence `{', '.join(disp)}`, each term is multiplied by **{fmt_num(r)}**.\n- Next term is **{fmt_num(n1)}** (then **{fmt_num(n2)}**)."
            )
            return {
                "tool": "math_sequence",
                "summary": f"Sequence ×{fmt_num(r)} -> {fmt_num(n1)}",
                "thought": f"2. Arvude suhe on konstantne (×{fmt_num(r)}) — geomeetriline jada.",
                "reply": reply,
                "value": n1,
                "verify_check": f"{fmt_num(nums[-1])} × {fmt_num(r)} = {fmt_num(n1)}",
            }

    # 3. Fibonacci-like (a[n] = a[n-1] + a[n-2])
    if len(nums) >= 4 and all(abs(nums[i] - (nums[i - 1] + nums[i - 2])) < 1e-9 for i in range(2, len(nums))):
        n1 = nums[-1] + nums[-2]
        n2 = n1 + nums[-1]
        reply = (
            f"See on **Fibonacci-tüüpi jada**, kus iga liige on kahe eelmise summa (`{fmt_num(nums[-2])} + {fmt_num(nums[-1])}`).\n"
            f"- Järgmine arv on **{fmt_num(n1)}** (ja järgmine **{fmt_num(n2)}**)."
            if is_et
            else f"This is a **Fibonacci-type sequence** where each term is the sum of the previous two (`{fmt_num(nums[-2])} + {fmt_num(nums[-1])}`).\n- Next term is **{fmt_num(n1)}**."
        )
        return {
            "tool": "math_sequence",
            "summary": f"Fibonacci sum -> {fmt_num(n1)}",
            "thought": "2. Kontrollin kahe eelmise liikme summat — klapib Fibonacci reegliga.",
            "reply": reply,
            "value": n1,
        }

    # 4. Second-order differences (quadratic polynomial / triangular / squares)
    if len(nums) >= 4:
        d1 = [nums[i + 1] - nums[i] for i in range(len(nums) - 1)]
        d2 = [d1[i + 1] - d1[i] for i in range(len(d1) - 1)]
        if all(abs(x - d2[0]) < 1e-9 for x in d2):
            next_d1 = d1[-1] + d2[0]
            n1 = nums[-1] + next_d1
            reply = (
                f"Jadas `{', '.join(disp)}` kasvavad järjestikuste arvude vahed alati **{fmt_num(d2[0])}** võrra "
                f"(vahed: `{', '.join(fmt_num(x) for x in d1)}`, järgmine vahe `{fmt_num(next_d1)}`).\n"
                f"- Seega järgmine arv on **{fmt_num(n1)}** (`{fmt_num(nums[-1])} + {fmt_num(next_d1)}`)."
                if is_et
                else f"In `{', '.join(disp)}`, the differences increase steadily by **{fmt_num(d2[0])}** (next diff `{fmt_num(next_d1)}`).\n- Next term is **{fmt_num(n1)}**."
            )
            return {
                "tool": "math_sequence",
                "summary": f"2nd-order diff -> {fmt_num(n1)}",
                "thought": f"2. Esimene vahede rida kasvab ühtlaselt +{fmt_num(d2[0])} — arvutan teist järku vahega.",
                "reply": reply,
                "value": n1,
            }
    return None


def _parse_linear_side(side: str, var: str) -> Optional[Tuple[float, float]]:
    """Parse linear side like '2x + 6 - x' into (coeff_var, constant)."""
    s = side.replace(" ", "").lower()
    s = re.sub(rf"(\d){var}", rf"\1*{var}", s)
    if s.startswith("-"):
        s = "0" + s
    s = s.replace("-", "+-")
    coeff, const = 0.0, 0.0
    for term in s.split("+"):
        if not term:
            continue
        if var in term:
            t_clean = term.replace(f"*{var}", "").replace(var, "")
            if t_clean in ("", "+"):
                c = 1.0
            elif t_clean == "-":
                c = -1.0
            else:
                try:
                    c = float(t_clean.replace(",", "."))
                except ValueError:
                    return None
            coeff += c
        else:
            try:
                const += float(term.replace(",", "."))
            except ValueError:
                return None
    return coeff, const


def _solve_equation(text: str, is_et: bool) -> Optional[Dict[str, Any]]:
    # Strip multi-letter prose words (like "lahenda", "solve", "find") while keeping 2x, x, y, digits, and operators
    stripped = re.sub(r"\b[a-zõäöü]{2,}\b", " ", text.lower())
    stripped = re.sub(r"(?<!\d)[.,]+|[.,]+(?!\d)", " ", stripped)
    m_eq = re.search(r"([0-9a-z.,+\-*/^()\s]+\s*=\s*[0-9a-z.,+\-*/^()\s]+)", stripped)
    if not m_eq:
        return None
    eq = re.sub(r"\s+", " ", m_eq.group(1)).strip(" .,;:")
    vars_found = sorted(set(re.findall(r"[a-z]", eq)))
    if len(vars_found) != 1:
        return None
    var = vars_found[0]
    lhs, rhs = eq.split("=", 1)

    # Check simple quadratic a*x^2 + b*x + c = 0
    if "^2" in eq or "**2" in eq:
        eq_std = eq.replace("^2", "**2").replace(" ", "")
        lhs_py, rhs_py = eq_std.split("=", 1)
        try:
            def eval_side(side_s: str, xv: float) -> float:
                expr_s = re.sub(rf"(\d){var}", rf"\1*{var}", side_s).replace(var, f"({xv})")
                return float(eval(expr_s, {"__builtins__": {}}, {}))
            if not re.search(r"[^0-9xya-z+\-*/().=]", eq_std):
                f0 = eval_side(lhs_py, 0) - eval_side(rhs_py, 0)
                f1 = eval_side(lhs_py, 1) - eval_side(rhs_py, 1)
                fm1 = eval_side(lhs_py, -1) - eval_side(rhs_py, -1)
                a = (f1 + fm1 - 2 * f0) / 2.0
                b = (f1 - fm1) / 2.0
                c = f0
                if abs(a) > 1e-9:
                    disc = b * b - 4 * a * c
                    if disc < 0:
                        reply = f"Ruutvõrrandil `{eq}` puuduvad reaalarvulised lahendid (diskriminant `Δ = {fmt_num(disc)} < 0`)." if is_et else f"`{eq}` has no real roots (`Δ = {fmt_num(disc)} < 0`)."
                    elif abs(disc) < 1e-9:
                        x1 = -b / (2 * a)
                        reply = f"Ruutvõrrandil `{eq}` on üks topeltlahend: **`{var} = {fmt_num(x1)}`** (`Δ = 0`)."
                    else:
                        x1 = (-b + math.sqrt(disc)) / (2 * a)
                        x2 = (-b - math.sqrt(disc)) / (2 * a)
                        reply = (
                            f"Lahendan ruutvõrrandi `{eq}` (`a={fmt_num(a)}, b={fmt_num(b)}, c={fmt_num(c)}`):\n"
                            f"- Diskriminant: `Δ = {fmt_num(disc)}`\n"
                            f"- Lahendid: **`{var}₁ = {fmt_num(x1)}`** ja **`{var}₂ = {fmt_num(x2)}`**."
                        )
                    return {
                        "tool": "math_algebra",
                        "summary": f"Quadratic {eq}",
                        "thought": f"2. Teisendan ruutvõrrandi kujule a{var}²+b{var}+c=0 ja arvutan diskriminandi.",
                        "reply": reply,
                    }
        except Exception:
            pass

    lp = _parse_linear_side(lhs, var)
    rp = _parse_linear_side(rhs, var)
    if not lp or not rp:
        return None
    a1, b1 = lp
    a2, b2 = rp
    net_a = a1 - a2
    net_b = b2 - b1
    if abs(net_a) < 1e-9:
        msg_no = "Võrrand on samasus (lõpmata palju lahendeid)." if abs(net_b) < 1e-9 else "Võrrandil lahend puudub."
        return {"tool": "math_algebra", "summary": f"Degenerate eq {eq}", "thought": "2. Muutujad taanduvad välja.", "reply": msg_no}

    sol = net_b / net_a
    sol_s = fmt_num(sol)
    check_l = a1 * sol + b1
    check_r = a2 * sol + b2
    reply = (
        f"Lahendan võrrandi **`{eq}`** samm-sammult:\n"
        f"- Koondan tundmatud: `{fmt_num(net_a)}{var} = {fmt_num(net_b)}`\n"
        f"- Jagan kordajaga: **`{var} = {sol_s}`**\n"
        f"- Kontroll: vasak pool = `{fmt_num(check_l)}`, parem pool = `{fmt_num(check_r)}` ✓"
        if is_et
        else f"Solving **`{eq}`** step-by-step:\n- Group terms: `{fmt_num(net_a)}{var} = {fmt_num(net_b)}`\n- Solution: **`{var} = {sol_s}`**\n- Check: LHS = `{fmt_num(check_l)}`, RHS = `{fmt_num(check_r)}` ✓"
    )
    return {
        "tool": "math_algebra",
        "expression": eq,
        "result": sol_s,
        "summary": f"{eq} => {var} = {sol_s}",
        "thought": f"2. Lahendan lineaarvõrrandi {eq}, saan {var}={sol_s} ja kontrollin mõlemat poolt.",
        "reply": reply,
        "value": sol_s,
        "verify_check": f"{fmt_num(check_l)} == {fmt_num(check_r)}",
    }


def _parse_2var_side(side: str, v1: str, v2: str) -> Optional[Tuple[float, float, float]]:
    """Parse linear expression in 2 variables into (c_v1, c_v2, const)."""
    s = side.replace(" ", "").lower()
    for v in (v1, v2):
        s = re.sub(rf"(\d){v}", rf"\1*{v}", s)
    if s.startswith("-"):
        s = "0" + s
    s = s.replace("-", "+-")
    c1 = c2 = const = 0.0
    for term in s.split("+"):
        if not term:
            continue
        if v1 in term and v2 not in term:
            t_c = term.replace(f"*{v1}", "").replace(v1, "")
            c1 += 1.0 if t_c in ("", "+") else (-1.0 if t_c == "-" else float(t_c.replace(",", ".")))
        elif v2 in term and v1 not in term:
            t_c = term.replace(f"*{v2}", "").replace(v2, "")
            c2 += 1.0 if t_c in ("", "+") else (-1.0 if t_c == "-" else float(t_c.replace(",", ".")))
        elif v1 not in term and v2 not in term:
            const += float(term.replace(",", "."))
        else:
            return None
    return c1, c2, const


def _solve_linear_system(text: str, is_et: bool) -> Optional[Dict[str, Any]]:
    stripped = re.sub(r"\b[a-zõäöü]{2,}\b", " ", text.lower())
    # Split clauses separated by newline, semicolon, or comma between equations (keeping decimals like 2,5 intact)
    clause_splits = re.split(r"[;\n]+|(?<!\d),|,(?!\d)|\s+(?:ja|ning|and)\s+", stripped)
    eqs: List[str] = []
    for part in clause_splits:
        cleaned_p = re.sub(r"(?<!\d)[.,]+|[.,]+(?!\d)", " ", part)
        m_e = re.search(r"([0-9a-z.,+\-*/()\s]+\s*=\s*[0-9a-z.,+\-*/()\s]+)", cleaned_p)
        if m_e:
            eqs.append(re.sub(r"\s+", " ", m_e.group(1)).strip(" .,;:"))
    if len(eqs) != 2:
        return None
    vars_found = sorted(set(re.findall(r"[a-z]", " ".join(eqs))))
    if len(vars_found) != 2:
        return None
    v1, v2 = vars_found
    try:
        rows: List[Tuple[float, float, float]] = []
        for eq in eqs:
            lhs, rhs = eq.split("=", 1)
            lp = _parse_2var_side(lhs, v1, v2)
            rp = _parse_2var_side(rhs, v1, v2)
            if not lp or not rp:
                return None
            rows.append((lp[0] - rp[0], lp[1] - rp[1], rp[2] - lp[2]))
        (a1, b1, c1), (a2, b2, c2) = rows
        det = a1 * b2 - a2 * b1
        if abs(det) < 1e-9:
            return {
                "tool": "math_algebra",
                "summary": f"System {eqs[0]} & {eqs[1]} no unique solution",
                "thought": "2. Determinant on 0 — võrrandisüsteemil pole ühest lahendit.",
                "reply": "Sellel võrrandisüsteemil puudub ühene lahend (determinant = 0)." if is_et else "This system does not have a unique solution (determinant = 0).",
            }
        x_val = (c1 * b2 - c2 * b1) / det
        y_val = (a1 * c2 - a2 * c1) / det
        xs, ys = fmt_num(x_val), fmt_num(y_val)
        chk1 = fmt_num(a1 * x_val + b1 * y_val)
        chk2 = fmt_num(a2 * x_val + b2 * y_val)
        reply = (
            f"Lahendan kahe tundmatuga võrrandisüsteemi (`{eqs[0]}` ja `{eqs[1]}`):\n"
            f"- **`{v1} = {xs}`**, **`{v2} = {ys}`**\n"
            f"- Kontroll: `{chk1} == {fmt_num(c1)}` ja `{chk2} == {fmt_num(c2)}` ✓"
            if is_et
            else f"Solving system (`{eqs[0]}` and `{eqs[1]}`):\n- **`{v1} = {xs}`**, **`{v2} = {ys}`**\n- Check: `{chk1} == {fmt_num(c1)}` and `{chk2} == {fmt_num(c2)}` ✓"
        )
        return {
            "tool": "math_algebra",
            "expression": f"{eqs[0]} ; {eqs[1]}",
            "result": f"{v1}={xs}, {v2}={ys}",
            "value": xs,
            "summary": f"System => {v1}={xs}, {v2}={ys}",
            "thought": f"2. Lahendan kahe muutujaga võrrandisüsteemi determinandiga: {v1}={xs}, {v2}={ys}.",
            "reply": reply,
            "verify_check": f"{chk1}=={fmt_num(c1)}, {chk2}=={fmt_num(c2)}",
        }
    except Exception:
        return None


def _solve_units(low: str, is_et: bool) -> Optional[Dict[str, Any]]:
    # Temperature C <-> F <-> K
    m_temp = re.search(r"(-?\d+(?:[.,]\d+)?)\s*(?:kraad\w*|°)?\s*(c|celsius\w*|f|fahrenheit\w*|k|kelvin\w*)\s+(?:to|in|on|mitu\s+on|kui\s+palju\s+on)?\s*(?:in\s+)?(c|celsius\w*|f|fahrenheit\w*|k|kelvin\w*)", low)
    if not m_temp:
        m_temp2 = re.search(r"mitu\s+(?:kraadi\s+)?(f|fahrenheit\w*|c|celsius\w*|k|kelvin\w*)\s+on\s+(-?\d+(?:[.,]\d+)?)\s*(?:kraad\w*|°)?\s*(c|celsius\w*|f|fahrenheit\w*|k|kelvin\w*)", low)
        if m_temp2:
            tgt_raw, val_s, src_raw = m_temp2.group(1), m_temp2.group(2), m_temp2.group(3)
        else:
            src_raw = tgt_raw = val_s = None
    else:
        val_s, src_raw, tgt_raw = m_temp.group(1), m_temp.group(2), m_temp.group(3)

    if val_s and src_raw and tgt_raw and src_raw[0] != tgt_raw[0]:
        v = float(val_s.replace(",", "."))
        s_u, t_u = src_raw[0].upper(), tgt_raw[0].upper()
        c_val = v if s_u == "C" else ((v - 32) * 5 / 9 if s_u == "F" else v - 273.15)
        out = c_val if t_u == "C" else (c_val * 9 / 5 + 32 if t_u == "F" else c_val + 273.15)
        return {
            "tool": "unit_convert",
            "summary": f"{fmt_num(v)}°{s_u} = {fmt_num(out)}°{t_u}",
            "thought": f"2. Teisendan temperatuuri {s_u} -> {t_u} täpse valemiga.",
            "reply": f"**{fmt_num(v)} °{s_u}** on **{fmt_num(out)} °{t_u}**." if is_et else f"**{fmt_num(v)} °{s_u}** equals **{fmt_num(out)} °{t_u}**.",
            "value": fmt_num(out),
        }

    # Linear unit conversion table in SI base per domain
    UNIT_TABLE = {
        # Time (base: second)
        "sekund": ("time", 1.0, "sekundit"), "sec": ("time", 1.0, "s"), "second": ("time", 1.0, "seconds"),
        "minut": ("time", 60.0, "minutit"), "min": ("time", 60.0, "min"), "minute": ("time", 60.0, "minutes"),
        "tund": ("time", 3600.0, "tundi"), "tunni": ("time", 3600.0, "tundi"), "hour": ("time", 3600.0, "hours"),
        "päev": ("time", 86400.0, "päeva"), "day": ("time", 86400.0, "days"),
        "nädal": ("time", 604800.0, "nädalat"), "week": ("time", 604800.0, "weeks"),
        "kuu": ("time", 2592000.0, "kuud"), "month": ("time", 2592000.0, "months"),
        "aast": ("time", 31536000.0, "aastat"), "year": ("time", 31536000.0, "years"),
        # Length (base: meter)
        "mm": ("len", 0.001, "mm"), "millimeetr": ("len", 0.001, "mm"),
        "cm": ("len", 0.01, "cm"), "sentimeetr": ("len", 0.01, "cm"),
        "meetr": ("len", 1.0, "m"), "meeter": ("len", 1.0, "meetrit"), "meter": ("len", 1.0, "m"),
        "km": ("len", 1000.0, "km"), "kilomeetr": ("len", 1000.0, "km"), "kilometer": ("len", 1000.0, "km"),
        "miil": ("len", 1609.344, "miili"), "mile": ("len", 1609.344, "miles"),
        # Mass (base: gram)
        "gramm": ("mass", 1.0, "g"), "gram": ("mass", 1.0, "g"),
        "kg": ("mass", 1000.0, "kg"), "kilogramm": ("mass", 1000.0, "kg"), "kilogram": ("mass", 1000.0, "kg"),
        "tonn": ("mass", 1e6, "tonni"), "ton": ("mass", 1e6, "tons"),
        # Data (base: MB)
        "kb": ("data", 1 / 1024.0, "KB"), "mb": ("data", 1.0, "MB"),
        "gb": ("data", 1024.0, "GB"), "tb": ("data", 1048576.0, "TB"),
        # Speed (base: m/s)
        "km/h": ("spd", 1 / 3.6, "km/h"), "m/s": ("spd", 1.0, "m/s"),
    }

    def match_unit(u: str) -> Optional[Tuple[str, float, str]]:
        u = u.lower().strip()
        if u in UNIT_TABLE:
            return UNIT_TABLE[u]
        for k, val in UNIT_TABLE.items():
            if len(k) >= 3 and u.startswith(k):
                return val
        return None

    m1 = re.search(r"(?:mitu|how many)\s+([a-zõäöü/]+)\s+(?:on|are in|in)\s+(\d+(?:[.,]\d+)?)\s*([a-zõäöü/]+)", low)
    m2 = re.search(r"(\d+(?:[.,]\d+)?)\s*([a-zõäöü/]+)\s+(?:to|in|mitu\s+on|on\s+mitu)\s+([a-zõäöü/]+)", low)
    if m1:
        tgt_s, qty_s, src_s = m1.group(1), m1.group(2), m1.group(3)
    elif m2:
        qty_s, src_s, tgt_s = m2.group(1), m2.group(2), m2.group(3)
    else:
        return None

    mu_src, mu_tgt = match_unit(src_s), match_unit(tgt_s)
    if not mu_src or not mu_tgt or mu_src[0] != mu_tgt[0]:
        return None
    qty = float(qty_s.replace(",", "."))
    res = qty * (mu_src[1] / mu_tgt[1])
    q_d, res_d = fmt_num(qty), fmt_num(res)
    return {
        "tool": "unit_convert",
        "summary": f"{q_d} {src_s} = {res_d} {mu_tgt[2]}",
        "thought": f"2. Teisendan ühikud domeenis `{mu_src[0]}`: {q_d} × ({mu_src[1]} / {mu_tgt[1]}) = {res_d}.",
        "reply": f"**{q_d} {src_s}** on **{res_d} {mu_tgt[2]}**." if is_et else f"**{q_d} {src_s}** equals **{res_d} {mu_tgt[2]}**.",
        "value": res_d,
        "op_template": f"unit:{src_s}->{tgt_s}",
        "verify_check": f"{q_d} * {fmt_num(mu_src[1] / mu_tgt[1])} = {res_d}",
    }


def _to_roman(n: int) -> str:
    vals = [(1000,"M"),(900,"CM"),(500,"D"),(400,"CD"),(100,"C"),(90,"XC"),(50,"L"),(40,"XL"),(10,"X"),(9,"IX"),(5,"V"),(4,"IV"),(1,"I")]
    out = []
    for v, sym in vals:
        while n >= v:
            out.append(sym)
            n -= v
    return "".join(out)


def _from_roman(s: str) -> Optional[int]:
    rom = {"I":1,"V":5,"X":10,"L":50,"C":100,"D":500,"M":1000}
    up = s.upper().strip()
    if not up or any(c not in rom for c in up):
        return None
    total = 0
    prev = 0
    for ch in reversed(up):
        val = rom[ch]
        total = total - val if val < prev else total + val
        prev = val
    return total if _to_roman(total) == up else None


def _solve_dates_bases_stats(norm: str, raw_low: str, is_et: bool) -> Optional[Dict[str, Any]]:
    # 1. Calendar countdowns & weekdays
    today = datetime.datetime.now(ZoneInfo("Europe/Tallinn")).date()
    weekdays_et = ["esmaspäev", "teisipäev", "kolmapäev", "neljapäev", "reede", "laupäev", "pühapäev"]
    weekdays_en = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    if any(k in norm for k in ("mitu päeva", "how many days")) and any(h in norm for h in ("jõulud", "christmas", "uue aasta", "new year", "vana aasta", "jaanipäev", "suve algus")):
        if "uue aasta" in norm or "new year" in norm:
            target = datetime.date(today.year + 1, 1, 1)
            label_et, label_en = "uue aastani", "New Year's Day"
        elif "jaanipäev" in norm or "suve algus" in norm:
            target = datetime.date(today.year, 6, 24)
            if target < today:
                target = datetime.date(today.year + 1, 6, 24)
            label_et, label_en = "jaanipäevani", "Midsummer"
        else:
            target = datetime.date(today.year, 12, 24)
            if target < today:
                target = datetime.date(today.year + 1, 12, 24)
            label_et, label_en = "jõuluõhtuni", "Christmas Eve"
        diff = (target - today).days
        return {
            "tool": "math_calendar",
            "summary": f"Days until {target}: {diff}",
            "thought": f"2. Arvutan päevade vahe tänasest ({today}) kuni kuupäevani {target}.",
            "reply": f"Tänasest (`{today.strftime('%d.%m.%Y')}`) on **{label_et}** (`{target.strftime('%d.%m.%Y')}`) jäänud **{diff} päeva**!" if is_et else f"There are **{diff} days** left until {label_en} (`{target.strftime('%Y-%m-%d')}`).",
            "value": diff,
        }

    m_rel = re.search(r"(?:mis kuupäev|mis päev|what date|what day).*(?:on|was|oli)\s+(\d{1,4})\s+(päeva|nädalat|days|weeks)\s+(pärast|tagasi|hiljem|varem|later|from now|ago)", norm)
    if m_rel:
        n_val = int(m_rel.group(1))
        unit = m_rel.group(2)
        dir_w = m_rel.group(3)
        delta_days = n_val * (7 if unit.startswith(("nädal", "week")) else 1)
        if dir_w in ("tagasi", "varem", "ago"):
            delta_days = -delta_days
        target_d = today + datetime.timedelta(days=delta_days)
        wd = (weekdays_et if is_et else weekdays_en)[target_d.weekday()]
        return {
            "tool": "math_calendar",
            "summary": f"Date {delta_days:+}d -> {target_d}",
            "thought": f"2. Nihutan tänast kuupäeva ({today}) {delta_days:+} päeva -> {target_d}.",
            "reply": f"`{target_d.strftime('%d.%m.%Y')}` (**{wd}**)." if is_et else f"`{target_d.strftime('%Y-%m-%d')}` (**{wd}**).",
            "value": target_d.strftime("%d.%m.%Y"),
        }

    m_born = (
        re.search(r"(?:sündinud|born(?:\s+in)?)\s+(\d{4})\b.*(?:kui vana|how old|vanus)", norm)
        or re.search(r"(?:kui vana|how old|vanus).*(?:sündinud|born(?:\s+in)?)\s+(\d{4})\b", norm)
        or re.search(r"(?:kui vana|how old|vanus).*?(?:aastal\s+)?(\d{4})\s*(?:\.\s*aastal)?\s*(?:sündinud|born)\b", norm)
    )
    if m_born:
        byear = int(m_born.group(1))
        if 1900 <= byear <= today.year:
            age_v = today.year - byear
            return {
                "tool": "math_calendar",
                "summary": f"Born {byear} -> age {age_v}",
                "thought": f"2. Lahutan praegusest aastast ({today.year}) sünniaasta ({byear}).",
                "reply": f"Aastal **{byear}** sündinud inimene on **{today.year}. aastal** (või saab) **{age_v}-aastane**." if is_et else f"Someone born in **{byear}** turns **{age_v} years old** in **{today.year}**.",
                "value": age_v,
            }

    m_date = re.search(r"(\d{1,2})\.(\d{1,2})\.(\d{4})|(\d{4})-(\d{1,2})-(\d{1,2})", raw_low)
    if m_date and any(k in norm for k in ("mis päev", "nädalapäev", "what day", "mitu päeva")):
        try:
            if m_date.group(1):
                d = datetime.date(int(m_date.group(3)), int(m_date.group(2)), int(m_date.group(1)))
            else:
                d = datetime.date(int(m_date.group(4)), int(m_date.group(5)), int(m_date.group(6)))
            wd = (weekdays_et if is_et else weekdays_en)[d.weekday()]
            diff = (d - today).days
            rel = f"Tänasest {diff} päeva pärast." if diff > 0 else (f"Oli {abs(diff)} päeva tagasi." if diff < 0 else "See on tänane päev!")
            return {
                "tool": "math_calendar",
                "summary": f"{d}: {wd} (diff={diff}d)",
                "thought": f"2. Määran kalendrist kuupäeva {d} nädalapäeva ja päevade vahe tänasega.",
                "reply": f"Kuupäev `{d.strftime('%d.%m.%Y')}` on **{wd}**. ({rel})" if is_et else f"`{d}` falls on **{wd}** ({diff} days from today).",
                "value": diff,
            }
        except ValueError:
            pass

    # 2. Binary / Hex conversions
    m_bin = re.search(r"(?:mis on\s+|teisenda\s+|convert\s+)?(\d+)\s+(?:kahendsüsteem\w*|binaar\w*|in binary|to binary)\b", norm)
    if m_bin:
        n = int(m_bin.group(1))
        return {
            "tool": "math_calc",
            "summary": f"{n} -> bin {bin(n)[2:]}",
            "thought": f"2. Teisendan kümnendarvu {n} kahendsüsteemi ja kuueteistkümnendsüsteemi.",
            "reply": (
                f"Arv **{n}** on kahendsüsteemis **`{bin(n)[2:]}`** (ja kuueteistkümnendsüsteemis `0x{n:X}`)."
                if is_et
                else f"**{n}** in binary is **`{bin(n)[2:]}`** (hex: `0x{n:X}`)."
            ),
            "value": bin(n)[2:],
        }
    m_b2d = re.search(r"\b(?:0b)?([01]{3,32})\s+(?:kümnendsüsteem\w*|to decimal|in decimal)\b", norm)
    if m_b2d:
        val = int(m_b2d.group(1), 2)
        return {
            "tool": "math_calc",
            "summary": f"0b{m_b2d.group(1)} = {val}",
            "thought": "2. Teisendan kahendarvu kümnendsüsteemi.",
            "reply": f"Kahendarv `{m_b2d.group(1)}` on kümnendsüsteemis **{val}**." if is_et else f"Binary `{m_b2d.group(1)}` equals **{val}** in decimal.",
            "value": val,
        }

    m_hex = re.search(r"(\d+)\s+(?:in hex|to hex|hex|kuueteistkümnendsüsteem\w*)\b", norm)
    if m_hex:
        n = int(m_hex.group(1))
        return {
            "tool": "math_calc",
            "summary": f"{n} -> 0x{n:X}",
            "thought": "2. Teisendan kuueteistkümnendsüsteemi.",
            "reply": f"Arv **{n}** on 16-süsteemis (hex) **`0x{n:X}`**." if is_et else f"**{n}** in hexadecimal is **`0x{n:X}`**.",
            "value": f"0x{n:X}",
        }

    # 3. Roman numerals
    m_to_rom = re.search(r"(?:mis on\s+|kirjuta\s+)?(\d+)\s+(?:rooma\s+numbr\w*|in roman numerals)", norm)
    if m_to_rom:
        n = int(m_to_rom.group(1))
        if 1 <= n <= 3999:
            r_s = _to_roman(n)
            return {
                "tool": "math_calc",
                "summary": f"{n} = {r_s}",
                "thought": f"2. Teisendan arvu {n} rooma numbriteks.",
                "reply": f"**{n}** on rooma numbrites **`{r_s}`**." if is_et else f"**{n}** in Roman numerals is **`{r_s}`**.",
                "value": r_s,
            }
    m_fr_rom = re.search(r"\b(?:mis on|what is|rooma number)\s+([ivxlcdm]{2,12})\b", norm)
    if m_fr_rom:
        val = _from_roman(m_fr_rom.group(1))
        if val is not None:
            return {
                "tool": "math_calc",
                "summary": f"{m_fr_rom.group(1).upper()} = {val}",
                "thought": "2. Dekodeerin rooma numbri kümnendarvuks.",
                "reply": f"Rooma number **`{m_fr_rom.group(1).upper()}`** on **{val}**." if is_et else f"Roman numeral **`{m_fr_rom.group(1).upper()}`** equals **{val}**.",
                "value": val,
            }

    # 4. Statistics ("leia keskmine: 4, 8, 12, 16" / "average of ...")
    if any(k in norm for k in ("keskmine", "mediaan", "average", "mean", "median")):
        nums = [float(x.replace(",", ".")) for x in re.findall(r"-?\d+(?:[.,]\d+)?", raw_low)]
        if len(nums) >= 2:
            total = sum(nums)
            avg = total / len(nums)
            s_nums = sorted(nums)
            mid = len(s_nums) // 2
            med = s_nums[mid] if len(s_nums) % 2 == 1 else (s_nums[mid - 1] + s_nums[mid]) / 2.0
            reply = (
                f"Arvude statistika ({len(nums)} arvu):\n"
                f"- **Aritmeetiline keskmine:** **{fmt_num(avg)}**\n"
                f"- **Mediaan:** **{fmt_num(med)}**\n"
                f"- **Summa:** `{fmt_num(total)}` · **Miinimum:** `{fmt_num(s_nums[0])}` · **Maksimum:** `{fmt_num(s_nums[-1])}`"
                if is_et
                else f"Statistics ({len(nums)} numbers):\n- **Mean:** **{fmt_num(avg)}**\n- **Median:** **{fmt_num(med)}**\n- **Sum:** `{fmt_num(total)}`"
            )
            return {
                "tool": "math_stats",
                "summary": f"avg={fmt_num(avg)}, med={fmt_num(med)}",
                "thought": f"2. Arvutan {len(nums)} arvu summa, keskmise, mediaani ning min/max väärtused.",
                "reply": reply,
                "value": fmt_num(avg),
            }
    return None


def try_solve_math(text: str, memory: List[Dict[str, Any]], is_et: bool) -> Optional[Dict[str, Any]]:
    norm = replace_number_words(normalize_text(text, repair_typos=True))
    raw_low = text.lower().strip()

    # Check working memory for last math result & op_template
    last_val: Optional[str] = None
    last_op_tpl: Optional[str] = None
    for turn in reversed(memory):
        for act in turn.get("actions") or []:
            if "value" in act and act["value"] is not None:
                last_val = str(act["value"])
                last_op_tpl = act.get("op_template")
                break
        if last_val is not None:
            break

    # 0. Parameter carry-over follow-up ("aga 5?" / "what about 9?" after "square of 2")
    m_follow = re.match(r"^(?:aga|kui on|what about|and)\s+(-?\d+(?:[.,]\d+)?)[?!.\s]*$", norm)
    if m_follow and last_op_tpl and "{x}" in last_op_tpl:
        x_s = m_follow.group(1).replace(",", ".")
        expr_filled = last_op_tpl.replace("{x}", x_s)
        try:
            res = safe_eval_expr(expr_filled)
            res_d = fmt_num(res)
            return {
                "tool": "math_calc",
                "expression": expr_filled,
                "result": res_d,
                "value": res_d,
                "op_template": last_op_tpl,
                "verify_check": f"{expr_filled} = {res_d}",
                "summary": f"{expr_filled} = {res_d}",
                "thought": f"2. Jätkan eelmist tehte malli `{last_op_tpl}` uue arvuga {x_s}.",
                "reply": (
                    f"Sama reegli järgi (`{expr_filled}`): vastus on **{res_d}**."
                    if is_et
                    else f"Applying the same operation (`{expr_filled}`): the answer is **{res_d}**."
                ),
            }
        except Exception:
            pass

    # 1. Units converter
    u_res = _solve_units(norm, is_et)
    if u_res:
        return u_res

    # 2. Equation systems (x + y = 10, x - y = 4) and single equations (2x + 6 = 14)
    sys_res = _solve_linear_system(norm, is_et)
    if sys_res:
        return sys_res
    eq_res = _solve_equation(norm, is_et)
    if eq_res:
        return eq_res

    # 2b. Dates, binary/hex, Roman numerals, and statistics
    dbs_res = _solve_dates_bases_stats(norm, raw_low, is_et)
    if dbs_res:
        return dbs_res

    # 3. Sequence patterns ("2, 4, 8, 16" / "1 1 2 3 5")
    if any(k in norm for k in ("järgmine", "järgmisena", "jada", "next", "sequence", "pattern")) or re.search(r"-?\d+(?:\s*,\s*-?\d+){2,}", norm):
        seq_nums = [float(x.replace(",", ".")) for x in re.findall(r"-?\d+(?:[.,]\d+)?", raw_low)]
        if len(seq_nums) >= 3:
            seq_res = _solve_sequence(seq_nums, is_et)
            if seq_res:
                return seq_res

    # 4. Prime check, prime factorization, GCD & LCM
    m_prime = re.search(r"(?:kas\s+(-?\d+)\s+on\s+algarv|is\s+(-?\d+)\s+a?\s*prime)", norm)
    if m_prime:
        n = int(m_prime.group(1) or m_prime.group(2))
        pr = _is_prime(n)
        if pr:
            reply = f"Jah, **{n}** on **algarv** (jagub ainult 1 ja iseendaga)." if is_et else f"Yes, **{n}** is a **prime number**."
        else:
            facs = _factorize(n) if n > 1 else []
            f_str = " × ".join(str(x) for x in facs) if facs else "—"
            reply = f"Ei, **{n}** ei ole algarv (algteguriteks lahutus: `{n} = {f_str}`)." if is_et else f"No, **{n}** is not prime (`{n} = {f_str}`)."
        return {"tool": "math_number_theory", "summary": f"Prime({n})={pr}", "thought": f"2. Kontrollin arvu {n} jagajaid.", "reply": reply, "value": n}

    m_fac = re.search(r"(?:tegurda|algtegurid|factorize|prime factors of)\s+(\d+)", norm)
    if m_fac:
        n = int(m_fac.group(1))
        if 2 <= n <= 10**10:
            facs = _factorize(n)
            f_str = " × ".join(str(x) for x in facs)
            return {
                "tool": "math_number_theory",
                "summary": f"Factors({n}) = {f_str}",
                "thought": f"2. Jagame arvu {n} järjest algteguritega.",
                "reply": f"**{n}** algteguriteks lahutatuna on **`{f_str}`**." if is_et else f"Prime factorization of **{n}**: **`{f_str}`**.",
                "value": n,
            }

    if any(k in norm for k in ("suurim ühistegur", "süt", "vähim ühiskordne", "vük", "gcd", "lcm")):
        int_nums = [abs(int(x)) for x in re.findall(r"\b\d+\b", norm)]
        if len(int_nums) >= 2:
            a, b = int_nums[0], int_nums[1]
            g = math.gcd(a, b)
            l_v = abs(a * b) // g if g else 0
            want_lcm = any(k in norm for k in ("vähim ühiskordne", "vük", "lcm"))
            main_v = l_v if want_lcm else g
            reply = (
                f"Arvude **{a}** ja **{b}** puhul:\n- **Suurim ühistegur (SÜT):** **{g}**\n- **Vähim ühiskordne (VÜK):** **{l_v}**"
                if is_et
                else f"For **{a}** and **{b}**:\n- **GCD:** **{g}**\n- **LCM:** **{l_v}**"
            )
            return {
                "tool": "math_number_theory",
                "summary": f"GCD({a},{b})={g}, LCM={l_v}",
                "thought": f"2. Arvutan Eukleidese algoritmiga SÜT={g} ja VÜK={l_v}.",
                "reply": reply,
                "value": main_v,
            }

    # 4b. Percentage change ("tõusis 40-lt 50-le" / "percent change from 40 to 50")
    m_pct_chg = re.search(
        r"(?:tõus\w*|kasv\w*|langes|vähenes|muutus|change|increase|decrease|from)\D*(-?\d+(?:[.,]\d+)?)\s*(?:-?lt|pealt|to)\s+(-?\d+(?:[.,]\d+)?)",
        norm,
    )
    if m_pct_chg and any(k in norm for k in ("%", "protsent", "percent")):
        v1 = float(m_pct_chg.group(1).replace(",", "."))
        v2 = float(m_pct_chg.group(2).replace(",", "."))
        if abs(v1) > 1e-9:
            pct = ((v2 - v1) / v1) * 100.0
            dir_et = "tõus" if pct >= 0 else "langus"
            dir_en = "increase" if pct >= 0 else "decrease"
            return {
                "tool": "math_calc",
                "expression": f"(({fmt_num(v2)} - {fmt_num(v1)}) / {fmt_num(v1)}) * 100",
                "result": f"{pct:+.2f}%",
                "value": fmt_num(round(abs(pct), 2)),
                "summary": f"{fmt_num(v1)} -> {fmt_num(v2)} ({pct:+.2f}%)",
                "thought": f"2. Arvutan protsentuaalse muutuse ({fmt_num(v1)} → {fmt_num(v2)}).",
                "reply": (
                    f"Muutus arvult **{fmt_num(v1)}** arvule **{fmt_num(v2)}** on **{abs(pct):.2f}% {dir_et}** (`{pct:+.2f}%`)."
                    if is_et
                    else f"Change from **{fmt_num(v1)}** to **{fmt_num(v2)}** is a **{abs(pct):.2f}% {dir_en}** (`{pct:+.2f}%`)."
                ),
            }

    # 5. Pythagoras with numbers ("pythagoras 3 ja 4" / "kaatetid 3 ja 4")
    if any(k in norm for k in ("pythagoras", "kaatet", "hüpotenuus", "hypotenuse")):
        nums = [float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", norm)]
        if len(nums) == 2:
            a, b = nums
            c = math.hypot(a, b)
            c_d = fmt_num(c)
            reply = (
                f"Pythagorase teoreemi järgi (`c = √(a² + b²)`):\n"
                f"- `c = √({fmt_num(a)}² + {fmt_num(b)}²) = √({fmt_num(a*a)} + {fmt_num(b*b)}) = √{fmt_num(a*a + b*b)}` = **{c_d}**"
                if is_et
                else f"By the Pythagorean theorem (`c = √(a² + b²)`): `√({fmt_num(a)}² + {fmt_num(b)}²)` = **{c_d}**."
            )
            return {
                "tool": "math_geometry",
                "summary": f"Pythagoras({fmt_num(a)}, {fmt_num(b)}) = {c_d}",
                "thought": f"2. Kasutan Pythagorase valemit √({fmt_num(a)}² + {fmt_num(b)}²) = {c_d}.",
                "reply": reply,
                "value": c_d,
            }

    # 6. Multi-shape Geometry (circle, rectangle, triangle, cube, sphere)
    m_circle = re.search(r"(?:ring|circle).*(?:raadius|radius)\s*(?:on|=)?\s*(\d+(?:[.,]\d+)?)", norm)
    if m_circle:
        r = float(m_circle.group(1).replace(",", "."))
        area = math.pi * r * r
        circ = 2 * math.pi * r
        return {
            "tool": "math_geometry",
            "summary": f"Circle r={fmt_num(r)} -> S={fmt_num(area)}, C={fmt_num(circ)}",
            "thought": f"2. Arvutan ringi pindala πr² ja ümbermõõdu 2πr raadiusega r={fmt_num(r)}.",
            "reply": (
                f"Ringi raadiusega `r = {fmt_num(r)}` korral:\n- **Pindala:** `S = π·r²` ≈ **{fmt_num(area)}**\n- **Ümbermõõt:** `C = 2π·r` ≈ **{fmt_num(circ)}**"
                if is_et
                else f"For a circle with radius `r = {fmt_num(r)}`:\n- **Area:** `π·r²` ≈ **{fmt_num(area)}**\n- **Circumference:** `2π·r` ≈ **{fmt_num(circ)}**"
            ),
            "value": fmt_num(area),
        }

    if any(k in norm for k in ("ristkülik", "rectangle")):
        g_nums = [float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", norm)]
        if len(g_nums) >= 2:
            a, b = g_nums[0], g_nums[1]
            area, perim = a * b, 2 * (a + b)
            return {
                "tool": "math_geometry",
                "summary": f"Rect {fmt_num(a)}x{fmt_num(b)} -> S={fmt_num(area)}",
                "thought": f"2. Arvutan ristküliku ({fmt_num(a)} × {fmt_num(b)}) pindala ja ümbermõõdu.",
                "reply": (
                    f"Ristküliku külgedega `{fmt_num(a)}` ja `{fmt_num(b)}`:\n- **Pindala:** **{fmt_num(area)}**\n- **Ümbermõõt:** **{fmt_num(perim)}**"
                    if is_et
                    else f"Rectangle (`{fmt_num(a)} × {fmt_num(b)}`):\n- **Area:** **{fmt_num(area)}**\n- **Perimeter:** **{fmt_num(perim)}**"
                ),
                "value": fmt_num(area),
            }

    if any(k in norm for k in ("kolmnurk", "kolmnurga", "triangle")):
        g_nums = [float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", norm)]
        if len(g_nums) == 2 and any(k in norm for k in ("alus", "kõrgus", "base", "height", "pindala", "area")):
            base, h = g_nums
            area = 0.5 * base * h
            return {
                "tool": "math_geometry",
                "summary": f"Triangle area={fmt_num(area)}",
                "thought": f"2. Arvutan kolmnurga pindala valemiga S = (alus × kõrgus) / 2.",
                "reply": (
                    f"Kolmnurga pindala (`alus = {fmt_num(base)}`, `kõrgus = {fmt_num(h)}`):\n- **S = ({fmt_num(base)} × {fmt_num(h)}) / 2 =** **{fmt_num(area)}**"
                    if is_et
                    else f"Triangle area (`base = {fmt_num(base)}`, `height = {fmt_num(h)}`):\n- **Area =** **{fmt_num(area)}**"
                ),
                "value": fmt_num(area),
            }

    if any(k in norm for k in ("kuup", "kuubi", "cube")) and any(k in norm for k in ("külg", "serv", "ruumala", "pindala", "side", "edge", "volume", "surface")):
        g_nums = [float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", norm)]
        if len(g_nums) == 1:
            a = g_nums[0]
            vol, surf = a ** 3, 6 * a * a
            return {
                "tool": "math_geometry",
                "summary": f"Cube a={fmt_num(a)} -> V={fmt_num(vol)}",
                "thought": f"2. Arvutan kuubi (a={fmt_num(a)}) ruumala a³ ja täispindala 6a².",
                "reply": (
                    f"Kuubi servaga `a = {fmt_num(a)}`:\n- **Ruumala:** `V = a³ =` **{fmt_num(vol)}**\n- **Täispindala:** `S = 6a² =` **{fmt_num(surf)}**"
                    if is_et
                    else f"Cube (`edge = {fmt_num(a)}`):\n- **Volume:** **{fmt_num(vol)}**\n- **Surface area:** **{fmt_num(surf)}**"
                ),
                "value": fmt_num(vol),
            }

    if any(k in norm for k in ("kera", "sphere")) and any(k in norm for k in ("raadius", "radius", "ruumala", "pindala", "volume")):
        g_nums = [float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", norm)]
        if len(g_nums) == 1:
            r = g_nums[0]
            vol, surf = (4.0 / 3.0) * math.pi * (r ** 3), 4.0 * math.pi * (r ** 2)
            return {
                "tool": "math_geometry",
                "summary": f"Sphere r={fmt_num(r)} -> V={fmt_num(vol)}",
                "thought": f"2. Arvutan kera (r={fmt_num(r)}) ruumala (4/3)πr³ ja pindala 4πr².",
                "reply": (
                    f"Kera raadiusega `r = {fmt_num(r)}`:\n- **Ruumala:** `V ≈` **{fmt_num(vol)}**\n- **Pindala:** `S ≈` **{fmt_num(surf)}**"
                    if is_et
                    else f"Sphere (`r = {fmt_num(r)}`):\n- **Volume:** ≈ **{fmt_num(vol)}**\n- **Surface area:** ≈ **{fmt_num(surf)}**"
                ),
                "value": fmt_num(vol),
            }

    # 7. Powers, Square, Cube, Square root (CRITICAL: catches "2 ruudus" and "square of 2" BEFORE Wikipedia!)
    m_sq_et = re.search(r"(-?\d+(?:[.,]\d+)?)\s+(?:ruudus|ruut)\b|arvu\s+(-?\d+(?:[.,]\d+)?)\s+ruut\b", norm)
    m_sq_en = re.search(r"\b(?:square of|squared)\s+(-?\d+(?:[.,]\d+)?)|(-?\d+(?:[.,]\d+)?)\s+squared\b", norm)
    if m_sq_et or m_sq_en:
        val_s = (m_sq_et.group(1) or m_sq_et.group(2)) if m_sq_et else (m_sq_en.group(1) or m_sq_en.group(2))
        x = float(val_s.replace(",", "."))
        res = x * x
        xd, rd = fmt_num(x), fmt_num(res)
        return {
            "tool": "math_calc",
            "expression": f"{xd} ** 2",
            "result": rd,
            "value": rd,
            "op_template": "({x})**2",
            "verify_check": f"{xd} × {xd} = {rd}",
            "summary": f"{xd}^2 = {rd}",
            "thought": f"2. Tuvastasin ruutu tõstmise (`{xd}² = {xd} × {xd}`). Arvutan täpselt: {rd}.",
            "reply": f"**{xd} ruudus** (`{xd}² = {xd} × {xd}`) on **{rd}**." if is_et else f"The **square of {xd}** (`{xd}² = {xd} × {xd}`) is **{rd}**.",
        }

    m_cu = re.search(r"(-?\d+(?:[.,]\d+)?)\s+(?:kuubis|kuup|cubed)\b|\bcube of\s+(-?\d+(?:[.,]\d+)?)", norm)
    if m_cu:
        x = float((m_cu.group(1) or m_cu.group(2)).replace(",", "."))
        res = x ** 3
        xd, rd = fmt_num(x), fmt_num(res)
        return {
            "tool": "math_calc",
            "expression": f"{xd} ** 3",
            "result": rd,
            "value": rd,
            "op_template": "({x})**3",
            "verify_check": f"{xd} × {xd} × {xd} = {rd}",
            "summary": f"{xd}^3 = {rd}",
            "thought": f"2. Tõstan arvu {xd} kuupi (`{xd}³`).",
            "reply": f"**{xd} kuubis** (`{xd}³`) on **{rd}**." if is_et else f"**{xd} cubed** (`{xd}³`) is **{rd}**.",
        }

    m_sqrt = re.search(r"(?:ruutjuur(?:\s+arvust)?|square root of|sqrt)\s*(?:of|\()?\s*(\d+(?:[.,]\d+)?)", norm)
    if m_sqrt:
        x = float(m_sqrt.group(1).replace(",", "."))
        if x < 0:
            return {"tool": "math_calc", "summary": "sqrt negative", "thought": "2. Negatiivsest arvust reaalarvulist ruutjuurt pole.", "reply": "Negatiivsel arvul puudub reaalarvuline ruutjuur."}
        res = math.sqrt(x)
        xd, rd = fmt_num(x), fmt_num(res)
        return {
            "tool": "math_calc",
            "expression": f"sqrt({xd})",
            "result": rd,
            "value": rd,
            "op_template": "sqrt({x})",
            "verify_check": f"{rd} × {rd} ≈ {xd}",
            "summary": f"sqrt({xd}) = {rd}",
            "thought": f"2. Arvutan ruutjuure √{xd} = {rd}.",
            "reply": f"**Ruutjuur arvust {xd}** (`√{xd}`) on **{rd}**." if is_et else f"The **square root of {xd}** (`√{xd}`) is **{rd}**.",
        }

    # 8. Percentages ("20% 150-st", "20% of 150", "150 + 20%", "mitu protsenti on 30 120-st")
    m_pct_ratio = re.search(r"(?:mitu protsenti on|what percent of)\s+(\d+(?:[.,]\d+)?)\s+(?:arvust\s+|of\s+|out of\s+)?(\d+(?:[.,]\d+)?)", norm)
    if m_pct_ratio:
        a = float(m_pct_ratio.group(1).replace(",", "."))
        b = float(m_pct_ratio.group(2).replace(",", "."))
        if "what percent of" in norm:
            # English word order: "what percent of B is A" if "is" present
            m_en_p = re.search(r"what percent of\s+(\d+(?:[.,]\d+)?)\s+is\s+(\d+(?:[.,]\d+)?)", norm)
            if m_en_p:
                b = float(m_en_p.group(1).replace(",", "."))
                a = float(m_en_p.group(2).replace(",", "."))
        if b != 0:
            pct = (a / b) * 100.0
            return {
                "tool": "math_calc",
                "expression": f"({fmt_num(a)} / {fmt_num(b)}) * 100",
                "result": f"{fmt_num(pct)}%",
                "value": fmt_num(pct),
                "summary": f"{fmt_num(a)}/{fmt_num(b)} = {fmt_num(pct)}%",
                "thought": f"2. Arvutan osakaalu protsentides: ({fmt_num(a)} / {fmt_num(b)}) × 100.",
                "reply": f"**{fmt_num(a)}** on arvust **{fmt_num(b)}** täpselt **{fmt_num(pct)}%**." if is_et else f"**{fmt_num(a)}** is **{fmt_num(pct)}%** of **{fmt_num(b)}**.",
            }

    m_pct_of = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:%|protsent\w*|percent)\s+(?:of|arvust\s+)?(\d+(?:[.,]\d+)?)(?:-?st)?", norm)
    if m_pct_of:
        p = float(m_pct_of.group(1).replace(",", "."))
        base = float(m_pct_of.group(2).replace(",", "."))
        val = (p / 100.0) * base
        return {
            "tool": "math_calc",
            "expression": f"{fmt_num(base)} * {fmt_num(p)} / 100",
            "result": fmt_num(val),
            "value": fmt_num(val),
            "summary": f"{fmt_num(p)}% of {fmt_num(base)} = {fmt_num(val)}",
            "thought": f"2. Arvutan {fmt_num(p)}% arvust {fmt_num(base)} = {fmt_num(val)}.",
            "reply": f"**{fmt_num(p)}%** arvust **{fmt_num(base)}** on **{fmt_num(val)}**." if is_et else f"**{fmt_num(p)}%** of **{fmt_num(base)}** is **{fmt_num(val)}**.",
        }

    # 9. General Arithmetic Expression + Follow-ups ("ja see miinus 3", "12 pluss 8", "2 astmes 5", "5!")
    expr = norm
    if last_val is not None:
        if any(ref in expr for ref in ("sellele", "sellest", "seda", "eelmisele", "eelmisest", "that", "it")):
            expr = re.sub(r"\b(sellele|sellest|seda|eelmisele|eelmisest|that|it)\b", last_val, expr)
        elif re.search(r"\b(liida|lisa|pane)\s+(veel\s+)?juurde\s+\d", expr) or re.match(r"^(?:ja\s+)?(?:pluss|miinus|korda|jagatud|\+|\-|\*|\/)\s*\d", expr):
            expr = f"{last_val} " + expr

    # Replace percentage inside arithmetic expressions like "150 + 20%"
    expr = re.sub(r"(\d+(?:[.,]\d+)?)\s*([+\-])\s*(\d+(?:[.,]\d+)?)\s*%", lambda m: f"{m.group(1)} {m.group(2)} ({m.group(1)} * {m.group(3)} / 100)", expr)
    expr = re.sub(r"(\d+)\s*!", r"factorial(\1)", expr)
    expr = re.sub(r"(\d+(?:[.,]\d+)?)\s*(?:astmes|to the power of)\s*(-?\d+(?:[.,]\d+)?)", r"\1 ** \2", expr)
    expr = (
        expr.replace(",", ".")
        .replace("^", "**")
        .replace("×", "*")
        .replace("÷", "/")
        .replace("pluss", "+")
        .replace("plus", "+")
        .replace("liida juurde", "+")
        .replace("liida", "+")
        .replace("miinus", "-")
        .replace("minus", "-")
        .replace("lahuta", "-")
        .replace("korda", "*")
        .replace("multiplied by", "*")
        .replace("times", "*")
        .replace("korruta", "*")
        .replace("jagatud", "/")
        .replace("jagada", "/")
        .replace("divided by", "/")
    )
    # Keep math tokens safely
    cleaned = re.sub(r"\b(sqrt|factorial|sin|cos|tan|log|ln|abs|pi)\b", r" \1 ", expr)
    allowed_tokens = re.findall(r"sqrt|factorial|sin|cos|tan|log|ln|abs|pi|\d+\.\d+|\d+|\*\*|[+\-*/()%]", cleaned)
    if not allowed_tokens:
        return None
    # Guard against merging disconnected numbers when non-math symbols (like '=') were stripped
    if re.search(r"\d\s+\d", " ".join(allowed_tokens)):
        return None
    joined = "".join(allowed_tokens)
    has_op = any(op in joined for op in ("+", "-", "*", "/", "sqrt", "factorial", "**"))
    has_num = bool(re.search(r"\d", joined))
    # Avoid interpreting date strings or plain single negative numbers as math
    if not has_op or not has_num:
        return None
    if re.match(r"^\d+\.\d+\.\d+$", joined) or re.match(r"^\d{4}-\d{1,2}-\d{1,2}$", norm.strip()):
        return None

    # Pretty display with spaces
    pretty = re.sub(r"\s+", " ", " ".join(allowed_tokens)).replace("**", "^").replace(" * ", " × ").replace(" / ", " / ").strip()
    try:
        res = safe_eval_expr(joined)
        res_d = fmt_num(res)
        # Inverse check note when simple binary op
        verify_check = f"{pretty} = {res_d}"
        op_tpl = None
        m_simple = re.match(r"^(-?\d+(?:\.\d+)?)\s*([+\-*/])\s*(-?\d+(?:\.\d+)?)$", " ".join(allowed_tokens))
        if m_simple:
            a_s, op_s, b_s = m_simple.groups()
            op_tpl = f"{{x}} {op_s} {b_s}"
            a_v, b_v = float(a_s), float(b_s)
            if op_s == "+":
                verify_check = f"{fmt_num(res)} - {b_s} = {a_s}"
            elif op_s == "-":
                verify_check = f"{fmt_num(res)} + {b_s} = {a_s}"
            elif op_s == "*" and a_v != 0:
                verify_check = f"{fmt_num(res)} / {a_s} = {b_s}"
            elif op_s == "/" and b_v != 0:
                verify_check = f"{fmt_num(res)} × {b_s} = {a_s}"

        return {
            "tool": "math_calc",
            "expression": pretty,
            "result": res_d,
            "value": res_d,
            "op_template": op_tpl,
            "verify_check": verify_check,
            "summary": f"{pretty} = {res_d}",
            "thought": f"2. Tuvastasin matemaatilise avaldise `{pretty}`. Arvutan täpselt -> {res_d}.",
            "reply": (
                f"Arvutuse **{pretty}** vastus on **{res_d}**."
                if is_et
                else f"The result of **{pretty}** is **{res_d}**."
            ),
        }
    except ZeroDivisionError:
        return {
            "tool": "math_calc",
            "summary": f"Zero division in {pretty}",
            "thought": "2. Kontrollisin avaldist — tuvastasin 0-ga jagamise katse.",
            "reply": "Nulliga jagada ei ole matemaatiliselt lubatud (tulemus on määramata)." if is_et else "Division by zero is undefined.",
        }
    except Exception:
        return None
