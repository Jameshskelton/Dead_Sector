import * as T from 'three';

// Cross-sections in metres, ordered from the working end toward the player.
type Ring=[z:number,rx:number,ry:number,x?:number,y?:number];
export function loft(rows:Ring[],sides=16){
  const positions:number[]=[],uv:number[]=[],indices:number[]=[];
  rows.forEach(([z,w,h,x=0,y=0],i)=>{
    for(let j=0;j<=sides;j++){
      const a=j/sides*Math.PI*2;
      positions.push(x+w*Math.sin(a),y+h*Math.cos(a),z);
      uv.push(j/sides,i/(rows.length-1));
      if(i&&j){
        const n=i*(sides+1)+j;
        indices.push(n-sides-2,n-1,n,n-sides-2,n,n-sides-1);
      }
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export const palmShape=loft([
  [-.031,.003,.006,.039,-.022],[-.019,.016,.039,.039,-.023],
  [.007,.019,.048,.039,-.022],[.032,.028,.049,.028,-.021],
  [.053,.042,.042,.012,-.016],[.074,.035,.031,.008,-.012],
  [.092,.008,.009,.013,-.017]
]);
export const knifePalm=loft([
  [-.049,.003,.004,.034,.005],[-.041,.015,.025,.035,.002],
  [-.016,.021,.033,.037,.001],[.025,.024,.036,.037,-.004],
  [.05,.03,.034,.033,-.012],[.077,.031,.029,.028,-.024],
  [.093,.008,.008,.029,-.034]
]);
export const supportPalm=loft([
  [-.061,.004,.004],[-.044,.043,.018],[-.02,.055,.023],
  [.022,.056,.025],[.054,.041,.022,-.012],[.072,.009,.007,-.018]
]);
export const phalanx=loft([
  [-1.1,.15,.16],[-1,.92,.87],[-.78,.93,.9],[-.38,.95,.9],
  [-.12,1,1],[0,.98,.98],[.08,.32,.35]
],12);

// A single ground blade. Each row describes the edge and spine, with a
// recessed fuller between two raised lands. The grind converges at the tip.
function bladeGeometry(){
  const rows=[
    [-.344,.012,.012,.0001],[-.302,-.006,.018,.004],
    [-.258,-.021,.028,.0065],[-.224,-.026,.031,.007],
    [-.112,-.026,.031,.007],[-.098,-.021,.031,.007],
    [-.086,-.021,.031,.007],[-.071,-.024,.031,.007]
  ];
  const profile=[[0,0],[.21,.77],[.54,1],[.61,.6],[.74,.6],[.8,1],[.95,.88],[1,.52]];
  const g=new T.BufferGeometry(),vertices:number[]=[],colors:number[]=[],uv:number[]=[];
  function vertex(i:number,j:number,sign:number,tint:number){
    const [z,edge,spine,w]=rows[i], [v,r]=profile[j];
    vertices.push(sign*w*r,edge+(spine-edge)*v,z);
    colors.push(tint*.9,tint*.97,tint);
    uv.push((z+.344)*3.6,v);
  }
  for(const side of [-1,1])for(let i=1;i<rows.length;i++)for(let j=1;j<profile.length;j++){
    const tint=[0,1,.49,.27,.14,.61,.42,.88][j];
    for(const [a,b] of [[1,1],[1,0],[0,0],[1,1],[0,0],[0,1]])
      vertex(i-a,j-b,side,j===1&&!b?.7:tint);
  }
  for(let i=1;i<rows.length;i++)for(const [a,s] of [[1,-1],[1,1],[0,1],[1,-1],[0,1],[0,-1]])
    vertex(i-a,7,s,.68);
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}
export const bladeShape=bladeGeometry();
export const leatherCore=loft([[-.063,.019,.022],[-.047,.019,.022],[.008,.022,.026],
  [.049,.019,.023],[.071,.021,.025]],12);
