import { useMovimientosSocio } from '../../../shared/hooks/useMovimientosSocio';
import { useDialogos } from '../../../shared/stores/dialogos.store';
import { detalleMovimiento } from '../lib/movimientosVista';
import { useFichaSocio } from './useSocios';

/** Busca la fila en el historial completo (ya está en caché si se está mirando) y arma su detalle. */
export function useDetalleMovimiento(socioId: string, ref: string) {
  const cerrar = useDialogos((estado) => estado.cerrar);
  const ficha = useFichaSocio(socioId);
  const movimientos = useMovimientosSocio(socioId, 'todo');

  const datos = movimientos.data;
  const filas = datos?.grupos.flatMap((grupo) => grupo.filas) ?? [];
  const buscar = (clave: string) => filas.find((movimiento) => movimiento.ref.join('|') === clave);
  const fila = buscar(ref);
  const detalle = datos && ficha.data && fila ? detalleMovimiento(fila, ficha.data.usuarios, datos.hoy, buscar) : null;
  const error = movimientos.error ?? ficha.error;
  const cargando = !detalle && !error && (movimientos.isPending || ficha.isPending);

  return {
    detalle,
    cerrar,
    mensaje: error instanceof Error ? error.message : cargando ? 'Cargando detalle…' : 'Este movimiento ya no existe.',
  };
}
