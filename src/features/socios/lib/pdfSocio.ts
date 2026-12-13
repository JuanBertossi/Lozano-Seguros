import { crearDocumentoPdf } from '../../../shared/lib/pdfListado';
import { avisar } from '../../../shared/stores/avisos.store';
import type { DatosPdfSocio } from '../api/socios.service';
import { conceptosAplicados, presentarMovimiento } from './movimientosVista';

type Movimiento = DatosPdfSocio['movimientos'][number];

const fecha = (valor: string) => valor.split('-').reverse().join('/');
const moneda = (valor: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: Number.isInteger(valor) ? 0 : 2, maximumFractionDigits: Number.isInteger(valor) ? 0 : 2 }).format(valor).replace(/ /g, ' ');
const escapar = (valor: string) => String(valor).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const redondear = (valor: number) => Math.round(valor * 100) / 100;

/**
 * Todo sale de los importes de las filas pendientes. El saldo es solo lo vencido (igual que "Total a pagar hoy" del sistema):
 * cuenta final = deuda vencida menos el saldo a favor. Las cuotas por vencer se informan aparte y no entran en ese saldo.
 */
function cuentaPdf(datos: DatosPdfSocio) {
  const pendientes = [...datos.movimientos, ...datos.futuros].filter(movimiento => movimiento.tipo !== 'pago' && !movimiento.pagado && movimiento.importe > 0);
  const suma = (lista: Movimiento[]) => redondear(lista.reduce((total, movimiento) => total + movimiento.importe, 0));
  const deuda = suma(pendientes.filter(movimiento => !movimiento.futuro));
  const porVencer = suma(pendientes.filter(movimiento => movimiento.futuro));
  const favor = datos.cuenta.favor;
  const neto = redondear(deuda - favor);
  const fechaCobro = datos.movimientos.find(movimiento => movimiento.tipo === 'pago')?.fecha ?? null;
  // La tabla va desde el último cobro (con todos los cobros de ese día) hasta hoy, más lo anterior que sigue impago y las cuotas futuras.
  const indiceCobro = datos.movimientos.reduce((ultimo, movimiento, indice) => (movimiento.tipo === 'pago' && movimiento.fecha === fechaCobro ? indice : ultimo), -1);
  const recientes = indiceCobro < 0 ? datos.movimientos : datos.movimientos.filter((movimiento, indice) => indice <= indiceCobro || !movimiento.pagado);
  const titular = neto < 0 ? `Saldo a favor: ${moneda(-neto)}` : `Saldo pendiente: ${moneda(neto)}`;
  // Cómo se llega al total, solo cuando hay saldo a favor que se descuenta de una deuda.
  const calculo = deuda > 0 && favor > 0 ? [
    ['Total adeudado', moneda(deuda)],
    [`Saldo a favor${fechaCobro ? ` (pago del ${fecha(fechaCobro)})` : ''}`, `- ${moneda(favor)}`],
    [neto < 0 ? 'Saldo a favor restante' : 'Total a pagar', moneda(Math.abs(neto))],
  ] : [];
  const aparte = porVencer > 0 ? `Cuotas por vencer (no incluidas en el saldo): ${moneda(porVencer)}` : '';
  // El pie de la tabla suma todas sus filas: con cuotas por vencer lo dice, para que la suma cierre.
  const pie = porVencer > 0 ? ['Total incluyendo cuotas a vencer', moneda(redondear(deuda + porVencer))] : ['Total adeudado', moneda(deuda)];
  return { pendientes, deuda, titular, calculo, aparte, pie, tabla: [...recientes, ...datos.futuros], titulo: fechaCobro ? `Movimientos desde el último pago (${fecha(fechaCobro)})` : 'Detalle de lo que se debe' };
}

function filasPdf(lista: Movimiento[], hoy: string, buscar: (clave: string) => Movimiento | undefined) {
  return lista.map(movimiento => {
    const vista = presentarMovimiento(movimiento, {}, hoy);
    // En un cobro, se detalla en qué conceptos se usó la plata.
    const conceptos = conceptosAplicados(movimiento, {}, hoy, buscar);
    const usos = conceptos.length ? 'Se usó para pagar:\n' + conceptos.map(concepto => `- ${concepto.texto}${concepto.monto ? ' · ' + concepto.monto : ''}${concepto.completo ? '' : ' (pago parcial)'}`).join('\n') : '';
    // No se repite "Seguro" (ya está en la columna Producto) ni se indica "contado", el vencimiento ni el medio del cobro.
    // En un cobro el monto es lo que se pagó en total: plata recibida + saldo a favor que se usó (un cobro puede ser solo con saldo a favor).
    const usado = vista.cobro ? movimiento.origen.usado ?? 0 : 0;
    const pagado = redondear(movimiento.importe + usado);
    const textoCobro = movimiento.importe > 0
      ? `Te pagó ${moneda(movimiento.importe)}${usado > 0 ? ` + ${moneda(usado)} de saldo a favor` : ''}`
      : usado > 0 ? `Se pagó con saldo a favor: ${moneda(usado)}` : `Te pagó ${moneda(0)}`;
    const texto = vista.cobro ? textoCobro : vista.texto.replace(/^Seguro /, '').split(' · ').filter(parte => parte !== 'contado').join(' · ');
    const sub = vista.sub.split(' · ').filter(parte => !/^(Venció|Vence) el /.test(parte) && !(vista.cobro && /^usó /.test(parte))).join(' · ');
    return [fecha(movimiento.fecha) + (movimiento.hora ? '\n' + vista.hora : ''), vista.nombre, [texto, sub, usos].filter(Boolean).join('\n').replace(/★/g, '*').replace(/\u00a0/g, ' '), vista.cobro ? `+ ${moneda(pagado)}` : vista.monto.replace(/\u00a0/g, ' ')];
  });
}

/** Total adeudado por producto. Solo sirve cuando hay más de un producto con saldo. */
function resumenProductos(lista: Movimiento[], hoy: string) {
  const porProducto = new Map<string, number>();
  for (const movimiento of lista) {
    const nombre = presentarMovimiento(movimiento, {}, hoy).nombre;
    porProducto.set(nombre, (porProducto.get(nombre) ?? 0) + movimiento.importe);
  }
  return porProducto.size < 2 ? [] : [...porProducto].map(([nombre, total]) => [nombre, moneda(redondear(total))]);
}

/** Hora actual de Argentina como "HH:mm". */
const horaActual = () => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());

const AVISO_FOTO = 'Los pagos posteriores a esta fecha y hora no figuran en este documento.';

function imprimirAlternativa(datos: DatosPdfSocio, cuenta: ReturnType<typeof cuentaPdf>, filas: string[][], hora: string) {
  const ventana = window.open('', '_blank');
  if (!ventana) { avisar('Sin internet no se pudo crear el PDF. Permití ventanas emergentes para imprimirlo.'); return; }
  const tabla = (filasTabla: string[][]) => filasTabla.map(fila => `<tr>${fila.map(valor => `<td>${escapar(valor).replace(/\n/g, '<br>')}</td>`).join('')}</tr>`).join('');
  const calculo = cuenta.calculo.length ? `<table style="width:auto">${tabla(cuenta.calculo)}</table>` : '';
  const filasImpresion = cuenta.tabla.map((movimiento, indice) => [fecha(movimiento.fecha), filas[indice][1], filas[indice][2], moneda(movimiento.importe)]);
  ventana.document.write(`<html><head><title>${escapar(datos.socio.nombre)}</title><style>body{font:13px system-ui,sans-serif;margin:24px;color:#1C1F24}table{width:100%;border-collapse:collapse;margin:8px 0 20px}th,td{border-bottom:1px solid #ddd;padding:6px;text-align:left}th{background:#f1f0eb}</style></head><body><p>KZU - Asesores de seguros</p><h2>${escapar(datos.socio.nombre)}</h2><p>Socio N° ${escapar(datos.socio.nro)} · Estado de cuenta al ${fecha(datos.hoy)} ${hora}</p><h3>${escapar(cuenta.titular)}</h3>${cuenta.aparte ? `<p>${escapar(cuenta.aparte)}</p>` : ''}${calculo}<h3>${escapar(cuenta.titulo)}</h3><table><tr><th>Fecha</th><th>Producto</th><th>Detalle</th><th>Monto</th></tr>${tabla(filasImpresion.length ? filasImpresion : [['', '', 'Sin deudas pendientes', '']])}</table><p style="color:#888">${AVISO_FOTO}</p><p style="color:#888">Elegí “Guardar como PDF” en la ventana de impresión.</p></body></html>`);
  ventana.document.close(); ventana.focus(); setTimeout(() => ventana.print(), 300);
}

export async function generarPdfSocio(datos: DatosPdfSocio, soloArmar: boolean) {
  if (!soloArmar) avisar('Armando el PDF…');
  const cuenta = cuentaPdf(datos);
  const porClave = new Map([...datos.movimientos, ...datos.futuros].map(movimiento => [movimiento.ref.join('|'), movimiento] as const));
  const filas = filasPdf(cuenta.tabla, datos.hoy, clave => porClave.get(clave));
  const hora = horaActual();
  let doc;
  try { doc = await crearDocumentoPdf(); } catch { if (!soloArmar) imprimirAlternativa(datos, cuenta, filas, hora); return null; }
  const ancho = doc.internal.pageSize.getWidth();
  const { socio } = datos;
  doc.setFillColor(14,107,79); doc.rect(0,0,ancho,30,'F'); doc.setTextColor(255); doc.setFont('helvetica','bold'); doc.setFontSize(17); doc.text(socio.nombre,14,14);
  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.text(`Socio N° ${socio.nro}${socio.tel?'  ·  '+socio.tel:''}${socio.dir?'  ·  '+socio.dir:''}`,14,21);
  doc.text(`Estado de cuenta al ${fecha(datos.hoy)} ${hora}`,ancho-14,14,{align:'right'}); doc.text('KZU - Asesores de seguros',ancho-14,21,{align:'right'});
  doc.setTextColor(30); doc.setFontSize(14); doc.setFont('helvetica','bold'); doc.text(cuenta.titular,14,42);
  let y = 50;
  if (cuenta.aparte) { doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.text(cuenta.aparte,14,49); y = 57; }
  if (cuenta.calculo.length) {
    const ultima = cuenta.calculo.length - 1;
    doc.autoTable({ startY:y, body:cuenta.calculo, theme:'plain', tableWidth:150, margin:{left:14,right:14},
      styles:{fontSize:10,cellPadding:1.6,textColor:30},columnStyles:{0:{cellWidth:105},1:{halign:'right',cellWidth:45}},
      didParseCell:(celda:{row:{index:number};cell:{styles:{fontStyle:string}}})=>{if(celda.row.index===ultima)celda.cell.styles.fontStyle='bold'},
    });
    y = doc.lastAutoTable.finalY + 6;
  }
  doc.setTextColor(30); doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.text(cuenta.titulo,14,y);
  doc.autoTable({ startY:y+3, head:[['Fecha','Producto','Detalle','Monto']], body:filas.length?filas:[['','','Sin deudas pendientes','']], foot:filas.length?[['','',...cuenta.pie]]:undefined,
    styles:{fontSize:9,cellPadding:2.2,textColor:30},headStyles:{fillColor:[241,240,235],textColor:80,fontStyle:'bold'},columnStyles:{0:{cellWidth:22},1:{cellWidth:24},3:{halign:'right',cellWidth:30}},margin:{left:14,right:14},footStyles:{fillColor:[255,255,255],textColor:30,fontStyle:'bold',halign:'right'},
  });
  const productos = resumenProductos(cuenta.pendientes, datos.hoy);
  if (productos.length) {
    doc.setFontSize(11); doc.setFont('helvetica','bold'); doc.setTextColor(30);
    const inicio = doc.lastAutoTable.finalY + 10;
    doc.text('Pendiente por producto', 14, inicio);
    doc.autoTable({ startY:inicio+3, head:[['Producto','Total']], body:productos,
      styles:{fontSize:9,cellPadding:2.2,textColor:30},headStyles:{fillColor:[241,240,235],textColor:80,fontStyle:'bold'},columnStyles:{1:{halign:'right'}},margin:{left:14,right:14},
    });
  }
  const paginas=doc.getNumberOfPages();for(let i=1;i<=paginas;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(130);doc.text(AVISO_FOTO,14,290);doc.text(`Página ${i} de ${paginas}`,ancho-14,290,{align:'right'})}
  const nombre=`${socio.nombre.replace(/[^\wáéíóúñÁÉÍÓÚÑ ]+/g,'').trim().replace(/\s+/g,'_')}_${datos.hoy}_${hora.replace(':','')}.pdf`;
  if(soloArmar)return {blob:doc.output('blob'),nombre};
  doc.save(nombre);avisar('PDF descargado');return null;
}
