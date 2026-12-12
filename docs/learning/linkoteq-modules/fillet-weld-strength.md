# Fillet Weld Strength — source reconciliation

Status: arithmetic preview, not approved engineering design. One worksheet, Sheet1; no defined names found in workbook XML. Historical reference as printed in A2: “Based on Page 3-40 S16-09”. No code clause or current edition independently verified. Source blob SHA: f969b45294eb98bb42e7ceeb21846795ffb91ff8. No source binary or electrode table is redistributed.

| Source cell | Meaning | Web field / output | Unit / cached example |
|---|---|---|---|
| B4 | L | lengthMm | mm (inferred), 127 |
| B5 | Fubase | baseUltimateMpa | MPa (inferred), 450 |
| B6 | Xu | electrodeUltimateMpa | MPa (inferred), 550 |
| B7 | angle | angleDeg | degrees, 0 |
| B8 | D | legMm | mm (inferred), 20 |
| B9 | φw | resistanceFactor | dimensionless, 0.67 |
| B10 | Mw | orientationFactor | dimensionless, 1 |
| B11 | SIN(B7*(PI()/180)) | sine | 0 |
| B12 | B8/2^0.5 | throatMm | mm, 14.142135623730949 |
| B17 | 0.67*B9*B12*B6*(1+0.5*B11^1.5)*B10 | weldNPerMm | 3491.6225748210536 N/mm |
| D17 | B17*B4*0.001 | weldKn | 443.43606700227383 kN |
| B18 | 0.67*B9*B8*B5 | baseNPerMm | 4040.1000000000008 N/mm |
| D18 | B18*B4*0.001 | baseKn | 513.09270000000015 kN |

The smaller of D17 and D18 is a new web comparison only. No PASS/FAIL or demand check. The workbook has a small electrode reference table (F4:G6); use manual electrode strength rather than copying the table. The source note identifies Mw as a strength reduction factor for multiple weld orientations. Its calculation and permitted values were not established. UI restrictions (positive physical inputs; 0–90 degree angle; both factors in (0,1]; finite results) are proposed domain guards, not verified code limits. Cached cell values were extracted from the source; Excel was not recalculated. The double 0.67 effect in the source is retained deliberately, not silently corrected. Independent tests cover the cached output, length scaling, 90 degree boundary, and invalid inputs. Current-code verification, workbook provenance/redistribution and professional review remain outstanding.
