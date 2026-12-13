import { useDialogo, useDialogos } from '../../../shared/stores/dialogos.store';
import { useDatosCobro } from '../hooks/useCobros';
import { CobroFormulario } from './CobroFormulario';
import { DialogoCarga } from '../../../shared/components/DialogoCarga';

/** "Registrar cobro". Se abre con `abrir({ tipo: 'cobro', sid, solo?, conFavor? })`; los conceptos y la cuenta se leen del servidor. */
export function CobroDialog() {
  const cobro = useDialogo('cobro');
  return cobro && <Contenido key={`${cobro.sid}|${cobro.solo ?? ''}|${cobro.conFavor ? 'favor' : ''}`} socioId={cobro.sid} solo={cobro.solo ?? null} conFavor={!!cobro.conFavor} />;
}

function Contenido({ socioId, solo, conFavor }: { socioId: string; solo: string | null; conFavor: boolean }) {
  const cerrar = useDialogos((estado) => estado.cerrar);
  const consulta = useDatosCobro(socioId, solo);
  if (!consulta.data) return consulta.error ? <DialogoCarga error={consulta.error.message} cerrar={cerrar} /> : null;
  // "Pagar con saldo a favor": todo lo vencido tildado y el saldo a favor en uso, sin cobrar plata.
  const datos = conFavor
    ? { ...consulta.data, inicial: { ...consulta.data.inicial, usarFavor: true, seleccionadas: consulta.data.conceptos.filter((concepto) => !concepto.futuro).map((concepto) => concepto.clave) } }
    : consulta.data;
  return <CobroFormulario datos={datos} cerrar={cerrar} soloFavor={conFavor} />;
}
