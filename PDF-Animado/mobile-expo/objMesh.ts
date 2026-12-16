export type ObjMesh={vertices:number[];triangles:number[]};
export function validateObjMesh(mesh:unknown):ObjMesh{const m=mesh as ObjMesh;if(!m||!Array.isArray(m.vertices)||!Array.isArray(m.triangles)||m.vertices.length<9||m.vertices.length>60000||m.vertices.length%3!==0||m.triangles.length<3||m.triangles.length>120000||m.triangles.length%3!==0||m.vertices.some(v=>!Number.isFinite(v)||Math.abs(v)>100000)||m.triangles.some(v=>!Number.isSafeInteger(v)||v<0||v>=m.vertices.length/3))throw Error('Malha OBJ inválida.');for(let i=0;i<m.triangles.length;i+=3){const [a,b,c]=m.triangles.slice(i,i+3);if(a===b||b===c||a===c)throw Error('Face OBJ degenerada.')}return m}
const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
export function parseLocalOBJ(text:string):ObjMesh{
 if(typeof text!=='string'||text.length>4*1024*1024||/[\x00-\x08\x0e-\x1f]/.test(text))throw Error('OBJ fora do limite.');const vertices:number[]=[],triangles:number[]=[];let normals=0,uvs=0;
 for(const line of text.split(/\r?\n/)){const row=line.split('#',1)[0].trim();if(!row)continue;const [kind,...v]=row.split(/\s+/);
  if(kind==='v'){if(v.length!==3||v.some(x=>!number.test(x)||!Number.isFinite(Number(x))||Math.abs(Number(x))>100000)||vertices.length>=60000)throw Error('Vértice inválido.');vertices.push(...v.map(Number));continue}
  if(kind==='vn'||kind==='vt'){if((kind==='vn'?v.length!==3:v.length<1||v.length>3)||v.some(x=>!number.test(x)||!Number.isFinite(Number(x))))throw Error('Atributo OBJ inválido.');if(kind==='vn')normals++;else uvs++;continue}
  if(kind==='f'){if(v.length<3||v.length>64)throw Error('Face inválida.');const face=v.map(x=>{const m=/^(-?[1-9]\d*)(?:\/(-?[1-9]\d*)?)?(?:\/(-?[1-9]\d*))?$/.exec(x);if(!m)throw Error('Índice inválido.');function index(raw:string,count:number){const n=Number(raw),i=n>0?n-1:count+n;if(!Number.isSafeInteger(i)||i<0||i>=count)throw Error('Índice fora da malha.');return i}if(m[2])index(m[2],uvs);if(m[3])index(m[3],normals);return index(m[1],vertices.length/3)});for(let k=1;k<face.length-1;k++){if(triangles.length>=120000)throw Error('Limite de faces.');triangles.push(face[0],face[k],face[k+1])}continue}
  // Names and grouping metadata are inert. Never resolve external MTL/textures.
  if(['o','g','s','usemtl','mtllib'].includes(kind))continue;
  throw Error('Comando OBJ não suportado: '+kind);
 }
 return validateObjMesh({vertices,triangles});
}
