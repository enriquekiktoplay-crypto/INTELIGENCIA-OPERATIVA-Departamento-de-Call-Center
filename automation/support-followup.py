"""Run privately on the tracking workbook. Write aggregate counts only."""
import json
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook


def normalized(value):
    value = unicodedata.normalize("NFD", str(value or "").upper())
    return " ".join("".join(c for c in value if not unicodedata.combining(c)).split())


# Codes are stable. Keep their order in sync with the view. Never copy cell text.
SITES = ["", "Acarigua", "Barinas", "Barquisimeto", "Calabozo", "Caracas", "Guanare",
         "Mantecal", "San Carlos", "San Felipe", "San Fernando", "Tucacas"]
REASONS = [
    "", "Estatus de visita", "Falla masiva en sede", "Certificación de servicio",
    "Sin servicio", "Fibra LOS", "Cliente reconectado", "NAP caída", "Intermitencia",
    "ONU defectuosa", "Falla IPTV", "Potencia desbalanceada", "Lentitud",
    "Reenvío de credenciales IPTV", "Inf. administrativa", "Configuración de router",
    "Falla de clientes / Accesos web", "Inf. instalación", "Puerto de OLT caído",
    "Fibra caída", "Inf. activación", "ONU de fábrica", "Inf. ventas", "Gamer Boost",
    "Falla de clientes / Acceso a bancos", "Inf. mudanza", "Sin respuesta",
    "Falla de clientes / Limitación por revendedor", "Falla de clientes / Video juegos"
]
SITE = {normalized(x): i for i, x in enumerate(SITES)}
REASON = {normalized(x): i for i, x in enumerate(REASONS)}
HEADER = {1: "CONTACTO", 2: "SEDE", 3: "COD-CONTRATO", 5: "NRO DE TLF",
          6: "MOTIVO", 8: "NRO DE CONTACTOS", 11: "TIPIFICACION",
          15: "CASO FINALIZADO", 17: "VISITA", 18: "ESCALADO"}


def contacts(value):
    # Additional contacts in explanatory parentheses have no uniform time window.
    match = re.fullmatch(r"(\d{1,4})(?:\.0)?(?:\s*\(.*\))?", str(value).strip())
    return int(match[1]) if match else None


def collect(book, cutoff):
    cases, days, audit = {}, set(), Counter()
    # Archived tabs precede the active tab. Prefer the last recorded status.
    for sheet in sorted(book, key=lambda s: normalized(s.title) == "HOJA1"):
        title = normalized(sheet.title)
        if title.startswith("RESUMEN"):
            continue
        found = False
        for number, row in enumerate(sheet.iter_rows(max_col=19, values_only=True), 1):
            if normalized(row[1]) == "CONTACTO":
                for i, header in HEADER.items():
                    if i == 18 and title == "SEPTIEMBRE" and normalized(row[i]) == "COLUMNA1":
                        continue
                    if normalized(row[i]) != header:
                        raise ValueError(f"Unexpected header at column {i+1}")
                found = True
                continue
            if not found or not any(row[1:]):
                continue
            stamp = row[1]
            if not isinstance(stamp, date):
                raise ValueError(f"Invalid contact date at row {number}")
            day = stamp.date() if isinstance(stamp, datetime) else stamp
            if day > cutoff:
                continue
            days.add(day)
            audit["rows"] += 1
            reason = normalized(row[11])
            if not re.match(r"^SOPORTE TECNICO\b", normalized(row[6])) or reason == "CHAT DE PRUEBA":
                audit["other"] += 1
                continue
            count = contacts(row[8])
            if count is None or count < 3:
                audit["unconfirmed"] += 1
                continue
            # These identifiers exist only in memory to reconcile carryovers.
            contract, phone = normalized(row[3]), normalized(row[5])
            key = (stamp, contract, phone, count)
            if not re.search(r"\d", contract + phone):
                key = (sheet.title, number)
            site = normalized(str(row[2] or "").split("(")[0])
            closed, visit, escalation = map(normalized, (row[15], row[17], row[18]))
            if key in cases:
                audit["carryovers"] += 1
                if not closed and cases[key][4]:
                    continue
            cases[key] = (day, SITE.get(site, 0), REASON.get(reason, 29), count,
                          closed, visit, escalation)
        if not found:
            raise ValueError("Missing tracking headers")
    if not days or not cases:
        raise ValueError("Empty source")
    return cases.values(), days, audit


def aggregate(book, cutoff):
    rows, days, audit = collect(book, cutoff)
    months = []
    for month in sorted({d.strftime("%Y-%m") for d in days}):
        daily = {d.day: 0 for d in sorted(days) if d.strftime("%Y-%m") == month}
        sites, reasons = defaultdict(lambda: [0]*4), Counter()
        counts = [0]*11
        for day, site, reason, qty, closed, visit, dest in rows:
            if day.strftime("%Y-%m") != month:
                continue
            daily[day.day] += 1
            reasons[reason] += 1
            escalated = dest in {"CAMPO", "ADMINISTRACION", "VENTAS", "SI"}
            state = [1, closed == "SI", closed == "NO", escalated]
            sites[site] = [a+b for a, b in zip(sites[site], state)]
            metrics = state + [qty, visit == "SI", visit not in ("SI", "NO"),
                               dest == "CAMPO", dest == "ADMINISTRACION", dest == "VENTAS",
                               not escalated and dest != "NO"]
            counts = [a+b for a, b in zip(counts, metrics)]
        months.append(dict(month=month, counts=counts, days=sorted(daily.items()),
                           sites=[[s, *v] for s, v in sorted(sites.items())],
                           reasons=sorted(reasons.items())))
    if sum(m["counts"][0] for m in months) != len(rows) or sum(audit.values())-audit["rows"]+len(rows) != audit["rows"]:
        raise ValueError("Unbalanced totals")
    return dict(kind="support-followup-v1", date=max(days).isoformat(), months=months), audit


if __name__ == "__main__":
    source, until, output = sys.argv[1:]
    target = Path(output).resolve()
    if target.is_relative_to(Path(__file__).resolve().parents[1]):
        raise ValueError("Choose a private output outside the repository")
    os.umask(0o077)
    workbook = load_workbook(source, read_only=True, data_only=True, keep_links=False)
    data, stats = aggregate(workbook, date.fromisoformat(until))
    workbook.close()
    with target.open("x", encoding="utf-8") as stream:
        json.dump(data, stream, separators=(",", ":"))
    print(json.dumps(dict(date=data["date"], audit=stats,
                          months={m["month"]: m["counts"][0] for m in data["months"]})))
