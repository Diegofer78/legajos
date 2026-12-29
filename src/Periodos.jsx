import { useState } from "react";

const RECARGOS = [
  ["recargoSemana", "Semana"], ["recargoSabado", "Sábado"], ["recargoDomingo", "Domingo"], ["recargoFeriado", "Feriado"],
];
const num = (v) => Number(v) || 0;
const nombreDe = (e) => `${e.apellido || "—"}, ${e.nombre || "—"}`;

export default function Periodos({ periodos, empleados, mesAnterior, mesSiguiente, inicio, etiqueta, money, uid, valores, liquidar, onGuardar, onCerrar, askConfirm }) {
  const [editando, setEditando] = useState(null); // { key, apertura, filas: { [empId]: valores }, marcados: {} }
  const [porcentaje, setPorcentaje] = useState("");

  const claves = Object.keys(periodos).filter((k) => periodos[k].estado !== "borrador").sort();
  const ultimo = claves[claves.length - 1] || inicio;
  const abierto = periodos[ultimo] && periodos[ultimo].estado === "abierto" ? ultimo : null;
  const proximo = mesSiguiente(ultimo);

  const editar = (key, apertura) => {
    const borrador = (periodos[key] && periodos[key].borrador) || {};
    const filas = {};
    empleados.forEach((e) => { filas[e.id] = JSON.parse(JSON.stringify(borrador[e.id] || valores(e, key))); });
    setEditando({ key, apertura, filas, marcados: {} });
    setPorcentaje("");
  };

  const cambiar = (id, patch) => setEditando((s) => ({ ...s, filas: { ...s.filas, [id]: { ...s.filas[id], ...patch } } }));
  const marcado = (id) => editando.marcados[id] !== false;

  const aplicarPorcentaje = () => {
    const p = Number(porcentaje);
    if (!p) return;
    setEditando((s) => {
      const filas = { ...s.filas };
      empleados.forEach((e) => {
        if (s.marcados[e.id] === false) return;
        const base = num(filas[e.id].valorHora);
        filas[e.id] = { ...filas[e.id], valorHora: String(Math.round(base * (1 + p / 100) * 100) / 100) };
      });
      return { ...s, filas };
    });
    setPorcentaje("");
  };

  const guardar = async (tipo) => {
    if (await onGuardar(editando.key, editando.filas, tipo)) setEditando(null);
  };

  const confirmarApertura = () => {
    const sinValor = empleados.filter((e) => !num(editando.filas[e.id].valorHora)).length;
    askConfirm(
      `Se va a abrir ${etiqueta(editando.key)} con estos valores para ${empleados.length} legajo(s).${sinValor ? ` Atención: ${sinValor} legajo(s) no tienen valor hora.` : ""} Los meses anteriores no cambian. Podrás corregirlos mientras el mes siga abierto. ¿Continuar?`,
      () => guardar("apertura")
    );
  };

  const cerrar = (key) => {
    const total = empleados.reduce((t, e) => t + liquidar(e, key).neto, 0);
    const [y, m] = key.split("-").map(Number);
    const sinTerminar = new Date(y, m, 0, 23, 59) > new Date();
    const semanas = empleados.reduce((t, e) => t + [1, 2, 3, 4].filter((n) => ((e.pagosSemanales || {})[key] || {})[`s${n}`] === undefined || ((e.pagosSemanales || {})[key] || {})[`s${n}`] === "").length, 0);
    askConfirm(
      `Cerrar ${etiqueta(key)}: ${empleados.length} legajo(s), total neto ${money(total)}.${semanas ? ` Hay ${semanas} pago(s) semanal(es) sin cargar.` : ""}${sinTerminar ? " El mes todavía no terminó." : ""} Después del cierre NO se puede modificar ni reabrir. Escribí CERRAR para confirmar.`,
      () => onCerrar(key),
      { danger: true, requireText: "CERRAR" }
    );
  };

  if (editando) {
    const { key, apertura, filas } = editando;
    const anterior = mesAnterior(key);
    const todos = empleados.every((e) => marcado(e.id));
    const celda = (e, campo, etiquetaCampo, ref, ancho = 100) => (
      <>
        <input type="number" min="0" step="0.01" style={{ width: ancho }} aria-label={`${etiquetaCampo} de ${nombreDe(e)}`}
          value={filas[e.id][campo] ?? ""} onChange={(ev) => cambiar(e.id, { [campo]: ev.target.value })} />
        <span className="per-ref">Ant. {money(ref[campo])}
          {num(ref[campo]) > 0 && num(filas[e.id][campo]) !== num(ref[campo]) && (
            <strong> {num(filas[e.id][campo]) > num(ref[campo]) ? "+" : ""}{Math.round((num(filas[e.id][campo]) / num(ref[campo]) - 1) * 1000) / 10}%</strong>
          )}
        </span>
      </>
    );
    return (
      <>
        <button className="back-link always" onClick={() => setEditando(null)}>← Volver a períodos (sin guardar)</button>
        <div className="detail-header">
          <div>
            <h2>{apertura ? "Apertura" : "Valores"} · {etiqueta(key)}</h2>
            <div className="sub">Como referencia se muestran los valores de {etiqueta(anterior)}.</div>
          </div>
          <div className="header-actions">
            {apertura ? (
              <>
                <button className="btn-secondary" onClick={() => guardar("borrador")}>Guardar borrador</button>
                <button className="btn-save" onClick={confirmarApertura}>Confirmar apertura</button>
              </>
            ) : (
              <button className="btn-save" onClick={() => guardar("valores")}>Guardar valores</button>
            )}
          </div>
        </div>
        <div className="per-bloque">
          <strong>Aumento en bloque a los marcados:</strong>
          <label>Valor hora + <input type="number" step="0.1" style={{ width: 80 }} value={porcentaje} onChange={(e) => setPorcentaje(e.target.value)} /> %</label>
          <button className="btn-secondary" onClick={aplicarPorcentaje}>Aplicar</button>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="per-tabla">
            <thead>
              <tr>
                <th><input type="checkbox" aria-label="Marcar todos" checked={todos} onChange={() => setEditando((s) => ({ ...s, marcados: Object.fromEntries(empleados.map((e) => [e.id, !todos])) }))} /></th>
                <th>Legajo</th><th>Valor hora</th><th>Presentismo</th><th>No remunerativo</th><th>Adicionales</th><th>Recargos %</th>
              </tr>
            </thead>
            <tbody>
              {empleados.map((e) => {
                const ref = valores(e, anterior);
                const ads = filas[e.id].adicionales || [];
                const setAds = (next) => cambiar(e.id, { adicionales: next });
                return (
                  <tr key={e.id}>
                    <td><input type="checkbox" aria-label={`Marcar ${nombreDe(e)}`} checked={marcado(e.id)} onChange={() => setEditando((s) => ({ ...s, marcados: { ...s.marcados, [e.id]: !marcado(e.id) } }))} /></td>
                    <td><strong>{nombreDe(e)}</strong><span className="per-ref">{e.sector || e.area || ""}</span></td>
                    <td>{celda(e, "valorHora", "Valor hora", ref)}</td>
                    <td>{celda(e, "presentismo", "Presentismo", ref)}</td>
                    <td>{celda(e, "noRemunerativo", "No remunerativo", ref)}</td>
                    <td>
                      {ads.map((a) => (
                        <div className="per-adicional" key={a.id}>
                          <input style={{ width: 110 }} placeholder="Concepto" aria-label="Concepto" value={a.concepto} onChange={(ev) => setAds(ads.map((x) => (x.id === a.id ? { ...x, concepto: ev.target.value } : x)))} />
                          <input type="number" min="0" step="0.01" style={{ width: 90 }} aria-label="Monto" value={a.monto} onChange={(ev) => setAds(ads.map((x) => (x.id === a.id ? { ...x, monto: ev.target.value } : x)))} />
                          <button className="row-remove" aria-label="Quitar adicional" onClick={() => setAds(ads.filter((x) => x.id !== a.id))}>✕</button>
                        </div>
                      ))}
                      <button className="add-row-btn" onClick={() => setAds([...ads, { id: uid(), concepto: "", monto: "" }])}>+ Agregar</button>
                      <span className="per-ref">Ant. {(ref.adicionales || []).length ? ref.adicionales.map((a) => `${a.concepto || "Sin concepto"} ${money(a.monto)}`).join(" · ") : "sin adicionales"}</span>
                    </td>
                    <td>
                      <div className="per-recargos">
                        {RECARGOS.map(([campo, nombre]) => (
                          <label key={campo}>{nombre}
                            <input type="number" min="0" step="1" value={filas[e.id][campo] ?? ""} onChange={(ev) => cambiar(e.id, { [campo]: ev.target.value })} />
                          </label>
                        ))}
                      </div>
                      <span className="per-ref">Ant. {RECARGOS.map(([c]) => ref[c] || 0).join(" · ")}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {empleados.length === 0 && <p className="hint">No hay legajos activos.</p>}
      </>
    );
  }

  return (
    <>
      <div className="detail-header">
        <div>
          <h2>Períodos de liquidación</h2>
          <div className="sub">Cada mes guarda sus propios valores. Un mes cerrado no se puede modificar.</div>
        </div>
        {!abierto && <button className="btn-save" onClick={() => editar(proximo, true)}>Abrir {etiqueta(proximo)}</button>}
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="per-tabla">
          <thead><tr><th>Período</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            {abierto && (
              <tr><td><strong>{etiqueta(proximo)}</strong></td><td>Sin abrir</td><td><span className="per-ref">Primero cerrá {etiqueta(abierto)}.</span></td></tr>
            )}
            {[...claves].reverse().map((k) => (
              <tr key={k}>
                <td><strong>{etiqueta(k)}</strong></td>
                <td>{periodos[k].estado === "abierto" ? <span className="badge-abierto">Abierto</span> : <span className="badge-cerrado">Cerrado {periodos[k].cerradoEn}</span>}</td>
                <td>
                  {periodos[k].estado === "abierto" ? (
                    <div className="header-actions">
                      <button className="btn-secondary" onClick={() => editar(k, false)}>Ver / editar valores</button>
                      <button className="btn-save" onClick={() => cerrar(k)}>Cerrar mes</button>
                    </div>
                  ) : <span className="per-ref">Solo consulta</span>}
                </td>
              </tr>
            ))}
            <tr><td><strong>Anteriores a {etiqueta(inicio)}</strong></td><td><span className="badge-cerrado">Cerrados</span></td><td><span className="per-ref">Solo consulta</span></td></tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
