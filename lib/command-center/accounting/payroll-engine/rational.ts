// Exact rational cents. Reduce after every operation; no binary floating-point tax intermediates.
import {roundRatio,safeNumber} from "./money";
const Z=BigInt(0),O=BigInt(1);
const abs=(x:bigint)=>x<Z?-x:x;
function gcd(a:bigint,b:bigint):bigint{a=abs(a);b=abs(b);while(b!==Z){const r=a%b;a=b;b=r;}return a||O;}
export class Q {
 readonly n:bigint;readonly d:bigint;
 constructor(n:bigint,d:bigint=O){if(d<=Z)throw Error("invalid_denominator");const g=gcd(n,d);this.n=n/g;this.d=d/g;}
 static of(n:number){if(!Number.isSafeInteger(n))throw Error("invalid_integer");return new Q(BigInt(n));}
 add(b:Q){return new Q(this.n*b.d+b.n*this.d,this.d*b.d);}
 sub(b:Q){return new Q(this.n*b.d-b.n*this.d,this.d*b.d);}
 mul(n:number,d=1){if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||d<=0)throw Error("invalid_ratio");return new Q(this.n*BigInt(n),this.d*BigInt(d));}
 cmp(b:Q){const n=this.n*b.d-b.n*this.d;return n<Z?-1:n>Z?1:0;}
 min(b:Q){return this.cmp(b)<=0?this:b;}
 max(b:Q){return this.cmp(b)>=0?this:b;}
 nonnegative(){return this.max(Q.of(0));}
 cents(){return safeNumber(roundRatio(this.n,this.d));}
 trace(){return {numerator:this.n.toString(),denominator:this.d.toString()};}
}
