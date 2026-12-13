import type { DetallePagoSocio, MovimientoServidor, MovimientosSocio, RegistroMovimiento } from '../../../shared/hooks/useMovimientosSocio';
const moneda=(n:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:Number.isInteger(n)?0:2}).format(n);
const fecha=(f?:string|null)=>f?f.split('-').reverse().join('/'):'—';
const dias=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const dia=(f:string)=>dias[new Date(f+'T12:00:00Z').getUTCDay()];
const medios:Record<string,string>={efectivo:'Efectivo',transferencia:'Transferencia',echeq:'E-cheq',cheque:'Cheque físico',mp:'Mercado Pago'};
const nombres:Record<string,string>={pago:'Pago',seg:'Seguros',q6:'Quini 6',lot:'Lotería',qui:'Quiniela',rifa:'Rifa Devoto'};
const colores:Record<string,string>={pago:'var(--ok)',seg:'var(--seg)',q6:'var(--q6)',lot:'var(--lot)',qui:'var(--qui)',rifa:'var(--rifa)'};
function medioTexto(m?:string,d?:DetallePagoSocio|null){if(!m)return '';let t=medios[m]||'';if(d){t+=[d.banco,d.nro?'N° '+d.nro:'',d.librador,d.fcobro?(m==='echeq'?'paga ':'cobro ')+fecha(d.fcobro):''].filter(Boolean).map(x=>' · '+x).join('');if(d.dep)t+=' · depositado'}return t}
export function actor(r:Pick<RegistroMovimiento,'por'|'modPor'|'modTs'>|null,usuarios:Record<string,string>,esPago:boolean){if(!r)return '';const nombre=(id:string)=>usuarios[id]||'';if(esPago&&r.por&&r.por!=='auto')return 'Cobró '+nombre(r.por);const a=r.por&&r.por!=='auto'?'Cargó '+nombre(r.por):r.por==='auto'?'Automático':'';const m=r.modPor&&r.modPor!==r.por?'editó '+nombre(r.modPor)+(r.modTs?' '+fecha(r.modTs.slice(0,10)):''):'';return[a,m].filter(Boolean).join(' · ')}
export function presentarMovimiento(m:MovimientoServidor,usuarios:Record<string,string>,hoy:string){const r=m.origen,i=m.indice??0;let texto='',sub='';
 if(m.tipo==='seg'){const c=m.cuota!;texto=`Seguro ${r.desc||''} · ${(r.cuotas?.length||0)>1?'cuota '+c.n+' de '+r.cuotas!.length:'contado'}`;sub=[c.abono?'Abono parcial '+moneda(c.abono):'',c.pago?'':(c.venc<=hoy?'Venció el ':'Vence el ')+fecha(c.venc)].filter(Boolean).join(' · ')}
 else if(m.tipo==='q6'){texto='Jugó Quini 6'+(m.especial?' · sorteo especial ★':'');sub=[r.abono?'Abono parcial '+moneda(r.abono):''].filter(Boolean).join(' · ')}
 else if(m.tipo==='lot'){const sorteo=m.sorteo||{};texto=`Compró el N° ${r.numero||''} · ${sorteo.nombre||'Lotería'}`;sub=[r.abono?'Abono parcial '+moneda(r.abono):''].filter(Boolean).join(' · ')}
 else if(m.tipo==='qui'){texto=`Jugó quiniela · ${r.numeros||''}`;sub=[r.abono?'Abono parcial '+moneda(r.abono):''].filter(Boolean).join(' · ')}
 else if(m.tipo==='rifa'){texto=`Rifa Devoto N° ${r.nro||''} · ${r.modo==='contado'?'contado':'cuota '+(i+1)+' de '+r.ncuotas}`;const abono=r.abonos?.[i];sub=[abono?'Abono parcial '+moneda(abono):'',m.pago?'':(m.vencimiento!<=hoy?'Venció el ':'Vence el ')+fecha(m.vencimiento)].filter(Boolean).join(' · ')}
 else {// Un cobro puede ser solo con saldo a favor (monto 0): lo que se pagó es la plata recibida más el saldo usado.
  texto=m.importe>0?'Te pagó '+moneda(m.importe)+(r.medio?' · '+medioTexto(r.medio,r.det):'')+(r.usado?' · y '+moneda(r.usado)+' de saldo a favor':''):r.usado?'Te pagó '+moneda(r.usado)+' con saldo a favor':'Te pagó '+moneda(0);const a=m.completos||0,b=m.parciales||0;sub=[a?`Saldó ${a} ${a>1?'conceptos':'concepto'}`:'',b?'abono parcial en '+b:'',r.quedo?'dejó '+moneda(r.quedo)+' a favor':''].filter(Boolean).join(' · ').replace(/^./,x=>x.toUpperCase())||'Pago a cuenta'}
 if(m.cobroUnico)sub='';
 let hora='—';if(m.hora){const d=new Date(m.hora);if(!Number.isNaN(d.getTime()))hora=d.toLocaleTimeString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',hour:'2-digit',minute:'2-digit',hour12:false})}
 return {clave:m.ref.join('|'),tipo:m.tipo,nombre:nombres[m.tipo],color:colores[m.tipo],hora,texto:texto.replace(/\u00a0/g,' '),sub:sub.replace(/\u00a0/g,' '),autor:actor(m.registro,usuarios,m.tipo==='pago'),monto:(m.tipo==='pago'?'+ ':'')+moneda(m.tipo==='pago'?m.importe+(r.usado||0):m.importe),pagado:m.pagado,cobro:m.tipo==='pago',unico:m.cobroUnico?.id||'',ref:m.ref};
}
/** Conceptos que un cobro canceló (o cubrió en parte). Si el concepto ya no está en la lista, se avisa. Vacío si la fila no es un cobro. */
export function conceptosAplicados(m:MovimientoServidor,usuarios:Record<string,string>,hoy:string,buscar:(ref:string)=>MovimientoServidor|undefined){
 return (m.tipo==='pago'?m.origen.aplicados??[]:[]).map(a=>{
  const fila=Array.isArray(a.ref)?buscar(a.ref.join('|')):undefined;
  const vista=fila&&presentarMovimiento(fila,usuarios,hoy);
  const monto=a.imp??(a.completo&&fila?fila.importe:undefined);
  return {texto:fila&&vista?`${fecha(fila.fecha)} · ${vista.nombre} · ${vista.texto.replace(/^Seguro /,'').split(' · ').filter(p=>p!=='contado').join(' · ')}`:'Concepto que ya no está disponible',monto:monto===undefined?'':moneda(monto),completo:!!a.completo};
 });
}
/** Todo lo que se sabe de una fila (etiqueta + valor), para el diálogo "Ver detalle". */
export function detalleMovimiento(m:MovimientoServidor,usuarios:Record<string,string>,hoy:string,buscar:(ref:string)=>MovimientoServidor|undefined=()=>undefined){
 const v=presentarMovimiento(m,usuarios,hoy),r=m.origen,i=m.indice??0,c=m.cuota;
 const filas:[string,string][]=[];
 const agregar=(etiqueta:string,valor?:string|null)=>{if(valor)filas.push([etiqueta,valor])};
 const estado=m.tipo==='pago'?'Cobro':m.futuro?'Por vencer':m.pagado?'Pagado':'Debe';
 agregar('Producto',v.nombre);agregar('Detalle',v.texto);agregar('Monto',v.monto);agregar('Estado',estado);
 if(m.tipo==='seg'&&c){agregar(c.pago?'Vencía el':c.venc<=hoy?'Venció el':'Vence el',fecha(c.venc));if(c.pago){agregar('Pagado el',fecha(c.pago));agregar('Medio de pago',medioTexto(c.medio,c.det))}if(c.abono)agregar('Abono parcial',moneda(c.abono))}
 else if(m.tipo==='rifa'){agregar(m.pago?'Vencía el':m.vencimiento!<=hoy?'Venció el':'Vence el',fecha(m.vencimiento));if(m.pago){agregar('Pagado el',fecha(m.pago));agregar('Medio de pago',medioTexto(r.medios?.[i],r.dets?.[i]))}if(r.abonos?.[i])agregar('Abono parcial',moneda(r.abonos![i]!))}
 else if(m.tipo==='pago'){agregar('Fecha',fecha(m.fecha));agregar('Medio de pago',medioTexto(r.medio,r.det));agregar('Aplicado a',v.sub)}
 else{agregar('Fecha',fecha(m.fecha));
  if(m.tipo==='q6'&&r.auto)agregar('Sorteo',dia(r.fecha!)+' · automática');
  if(m.tipo==='lot'){const sorteo=m.sorteo||{};agregar('Sorteo',sorteo.fecha?fecha(sorteo.fecha):'');agregar('Fracción',sorteo.frac!==undefined&&(r.frac||0)>=sorteo.frac?'Entero':String(r.frac??'')+(sorteo.frac!==undefined?' de '+sorteo.frac:''));agregar('Progresión',r.progresion)}
  if(r.abono)agregar('Abono parcial',moneda(r.abono));
  if(m.pagado&&r.fpago){agregar('Pagado el',fecha(r.fpago));agregar('Medio de pago',medioTexto(r.medio,r.det))}}
 if(m.cobroUnico){agregar('Cobrado el',fecha(m.cobroUnico.fecha));agregar('Medio de pago',medioTexto(m.cobroUnico.medio,m.cobroUnico.det))}
 agregar('Registro',actor(r,usuarios,m.tipo==='pago'));
 if(v.hora!=='—')agregar('Hora',v.hora);
 return {titulo:v.nombre+' · '+estado,filas,pagado:m.pagado,aplicados:conceptosAplicados(m,usuarios,hoy,buscar)};
}
/** Suma de lo impago que muestra la lista (cada grupo ya trae su "debe"). */
const totalAdeudado=(datos:MovimientosSocio)=>Math.round(datos.grupos.reduce((suma,g)=>suma+g.debe,0)*100)/100;
export function presentarMovimientos(datos:MovimientosSocio,usuarios:Record<string,string>){return {cantidad:datos.cantidad,favor:datos.cuenta.favor?moneda(datos.cuenta.favor):'',saldo:datos.cuenta.debe?'Total a pagar '+moneda(datos.cuenta.debe):datos.cuenta.aFavor?'Tiene a favor '+moneda(datos.cuenta.aFavor):'Al día',deuda:!!datos.cuenta.debe,adeudado:totalAdeudado(datos)?moneda(totalAdeudado(datos)):'',descuento:totalAdeudado(datos)&&datos.cuenta.favor?moneda(Math.min(datos.cuenta.favor,totalAdeudado(datos))):'',grupos:datos.grupos.map(g=>({fecha:g.fecha,titulo:(g.fecha===datos.hoy?'Hoy · ':g.fecha===datos.ayer?'Ayer · ':'')+dia(g.fecha)+' '+fecha(g.fecha),debe:g.debe?moneda(g.debe):'',cobrado:g.cobrado?moneda(g.cobrado):'',filas:g.filas.map(m=>presentarMovimiento(m,usuarios,datos.hoy))}))};}
