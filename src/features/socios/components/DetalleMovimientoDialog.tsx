import { useEffect, useRef } from 'react';
import { abrirModal } from '../../../shared/lib/dialogo';
import { useDialogo } from '../../../shared/stores/dialogos.store';
import { useDetalleMovimiento } from '../hooks/useDetalleMovimiento';
import { btnMd, cuerpo, dialogo as marco, pie, titulo } from './estilos';

export function DetalleMovimientoDialog() {
  const d = useDialogo('detalleMovimiento');
  return d && <Contenido key={`${d.sid}|${d.ref}`} socioId={d.sid} refMovimiento={d.ref} />;
}

function Contenido({ socioId, refMovimiento }: { socioId: string; refMovimiento: string }) {
  const a = useDetalleMovimiento(socioId, refMovimiento);
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => { abrirModal(dialogo.current); }, []);
  return (
    <dialog ref={dialogo} aria-labelledby="titulo-detalle-movimiento" className={marco} onCancel={(evento) => { evento.preventDefault(); a.cerrar(); }}>
      <div className={cuerpo}>
        <h2 id="titulo-detalle-movimiento" className={titulo}>{a.detalle ? a.detalle.titulo : 'Detalle del movimiento'}</h2>
        {a.detalle
          ? <dl className="mb-2 grid grid-cols-[130px_1fr] gap-x-4 gap-y-2.5 text-[15px] max-[820px]:grid-cols-1 max-[820px]:gap-y-0.5">
              {a.detalle.filas.map(([etiqueta, valor]) => <div key={etiqueta + valor} className="contents"><dt className="text-[var(--mu)]">{etiqueta}</dt><dd className="m-0 font-medium max-[820px]:mb-2">{valor}</dd></div>)}
            </dl>
          : <p role="status" className="text-[var(--mu)]">{a.mensaje}</p>}
        {a.detalle && a.detalle.aplicados.length > 0 && <>
          <h3 className="mb-1.5 mt-4 text-[15px] font-semibold">Conceptos que cubrió este pago ({a.detalle.aplicados.length})</h3>
          <ul className="m-0 list-none divide-y divide-solid divide-[var(--ln2)] p-0 text-[14.5px]">
            {a.detalle.aplicados.map((aplicado, indice) => <li key={indice} className="flex items-baseline justify-between gap-3 py-2">
              <span>{aplicado.texto}</span>
              <span className="whitespace-nowrap font-semibold">{aplicado.monto}{' '}<span className={aplicado.completo ? 'text-xs font-medium text-[var(--ok)]' : 'text-xs font-medium text-[var(--warn)]'}>{aplicado.completo ? '✓ completo' : 'parcial'}</span></span>
            </li>)}
          </ul>
        </>}
      </div>
      <div className={pie}><span /><button type="button" className={btnMd} onClick={a.cerrar}>Cerrar</button></div>
    </dialog>
  );
}
