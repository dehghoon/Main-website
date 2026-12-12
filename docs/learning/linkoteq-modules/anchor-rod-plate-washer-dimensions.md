# Anchor Rod Plate Washer Dimensions — source reconciliation

Status: arithmetic preview, not approved for professional engineering use. One sheet, Sheet1; no defined names found in workbook XML. No standard or edition identified. Source blob SHA: 061bb4b28ca955f6b51b78256a7f82ffba3334ac. No source workbook or grade table redistributed.

| Source cell | Meaning / formula | Web field or output | Unit / cached example |
|---|---|---|---|
| B3 | fyrod | rodYieldMpa | MPa, 379 |
| B4 | fyplate | plateYieldMpa | MPa, 300 |
| B5 | rod diameter | rodDiameterMm | mm, 25.4 |
| B8 | φc | concreteFactor | dimensionless, 0.65 |
| B9 | φs | steelFactor | dimensionless, 0.9 |
| B10 | f'c | concreteStrengthMpa | MPa, 35 |
| B17 | Xplate | plateSideMm | mm, 127 |
| B6 | B5+2 | holeDiameterMm | mm, 27.4 |
| B11 | 0.85*B8*B10 | bearingMpa | MPa (inferred), 19.3375 |
| B13 | (PI()*(B5/2)^2)*B9*B3 | rodForceN | N (inferred), 172837.92112015648 |
| B14 | B13/B11 | requiredAreaMm2 | mm² (inferred), 8937.9661859163025 |
| B15 | (B14+(PI()*(B6/2)^2))^0.5 | requiredSideMm | mm, 97.60948576377487 |
| B19 | B13/(B17^2-(PI()*(B6/2)^2)) | pressureMpa | MPa (inferred), 11.122593374127279 |
| B20 | B19*B17 | lineLoadNPerMm | N/mm (inferred), 1412.5693585141644 |
| B21 | 0.5*B20*((B17-B6)*0.5)^2 | momentNmm | N·mm (inferred), 1751614.2559447337 |
| B22 | (B21/(0.9*B4*0.25*B17))^0.5 | thicknessMm | mm, 14.294385448313875 |

Net selected area is a newly exposed intermediate of B19. The rod force is converted from N to kN for the result card and shown in N in the trace. The workbook uses gross rod area, a fixed 2 mm hole allowance and a fixed 0.9 plate factor distinct from B9. These are reproduced, not validated. No grade reference table F3:H5 is copied. Guards are proposed arithmetic-domain constraints (positive inputs, factors at most one, plate side exceeding hole diameter, finite positive results). The example uses cached values; Excel was not recalculated. Tests cover all nine cached formulas, bearing-area boundary, inverse-square-root thickness scaling and invalid inputs. Current code basis, threaded area, edge conditions, anchor failure modes, plate detailing and engineering review remain unresolved. No adequacy verdict.
