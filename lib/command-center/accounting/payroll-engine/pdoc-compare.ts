import {calculateRegularTaxShadow,type TaxProfile} from "./regular-tax";
import type {ShadowInput} from "./contributions";
import {requireCents} from "./money";
import {selectContributionRates} from "./rates";
export const expectedKeys=["grossCents","incomeTaxCents","cppCents","cpp2Cents","eiCents","employerCppCents","employerCpp2Cents","employerEiCents","netPayCents","craRemittanceCents"] as const;
export type Expected=Record<(typeof expectedKeys)[number],number>;
export type RegularFixture={id:string;edition:122|123|124;caseFamilies:string[];input:ShadowInput;taxProfile:TaxProfile;expected:Expected};
export function compareRegularFixture(f:RegularFixture){
 if(!f||typeof f.id!=="string"||!f.id.trim()||!Array.isArray(f.caseFamilies)||!f.caseFamilies.length||!f.expected||typeof f.expected!=="object"||Object.keys(f.expected).length!==expectedKeys.length)throw Error("invalid_pdoc_fixture");
 if(selectContributionRates(f.input.payDate).edition!==f.edition)throw Error("fixture_edition_mismatch");
 const actual=calculateRegularTaxShadow(f.input,f.taxProfile);
 const differences=expectedKeys.map(field=>({field,expected:requireCents(f.expected[field]),actual:actual[field],delta:actual[field]-f.expected[field]})).filter(x=>x.delta!==0);
 return {id:f.id,edition:f.edition,matched:differences.length===0,differences,canFinalize:false as const};
}
