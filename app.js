// Pega aquí tu URL de Google Apps Script (termina en /exec)
const URL_APPS_SCRIPT = "https://script.google.com/macros/s/AKfycbznGApwPc_E_kGczd-taSm8dsBm06VwsHeJA3mlPr5UK1uL47vr1RaDhDfgwBBezmlH/exec";

// Registrar Service Worker para abrir sin internet
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

const fechaInput = document.getElementById("fecha");
fechaInput.valueAsDate = new Date();

const redBadge = document.getElementById("redBadge");
function actualizarEstadoRed() {
  redBadge.textContent = navigator.onLine ? "En línea" : "Sin internet";
}
window.addEventListener("online", actualizarEstadoRed);
window.addEventListener("offline", actualizarEstadoRed);
actualizarEstadoRed();

let imagenBase64 = "";
let facturas = JSON.parse(localStorage.getItem("facturas") || "[]");
let pendientes = JSON.parse(localStorage.getItem("pendientes") || "[]");
renderLista();

// Comprimir foto en el celular
document.getElementById("foto").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const maxW = 1000;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      imagenBase64 = canvas.toDataURL("image/jpeg", 0.7);
      const preview = document.getElementById("preview");
      preview.src = imagenBase64;
      preview.style.display = "block";
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

// Guardar factura (en nube si hay red, o en cola si no hay internet)
document.getElementById("facturaForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const status = document.getElementById("status");
  const btn = document.getElementById("btnGuardar");
  if (!imagenBase64) return alert("Primero toma o selecciona una foto.");

  const datos = {
    fecha: document.getElementById("fecha").value,
    proveedor: document.getElementById("proveedor").value,
    categoria: document.getElementById("categoria").value,
    valor: Number(document.getElementById("valor").value),
    motivo: document.getElementById("motivo").value,
    imagen: imagenBase64
  };

  btn.disabled = true;
  let subida = false;

  if (navigator.onLine && URL_APPS_SCRIPT.startsWith("http")) {
    status.textContent = "Subiendo a Google Drive...";
    try {
      await fetch(URL_APPS_SCRIPT, {
        method: "POST",
        mode: "no-cors",
        body: JSON.stringify(datos)
      });
      subida = true;
      status.textContent = "Factura guardada en la nube.";
    } catch (err) {
      status.textContent = "Sin conexión. Guardada como pendiente en el celular.";
    }
  } else {
    status.textContent = "Guardada en el celular (pendiente de subir).";
  }

  if (!subida) {
    pendientes.push(datos);
    localStorage.setItem("pendientes", JSON.stringify(pendientes));
  }

  facturas.unshift({
    Fecha: datos.fecha,
    Proveedor: datos.proveedor,
    Categoria: datos.categoria,
    Valor: datos.valor,
    Motivo: datos.motivo,
    Estado: subida ? "En nube" : "Pendiente"
  });
  localStorage.setItem("facturas", JSON.stringify(facturas));
  renderLista();

  e.target.reset();
  fechaInput.valueAsDate = new Date();
  document.getElementById("preview").style.display = "none";
  imagenBase64 = "";
  btn.disabled = false;
});

// Subir facturas pendientes cuando vuelva internet
document.getElementById("btnSincronizar").addEventListener("click", async () => {
  if (!navigator.onLine) return alert("Aún no tienes conexión a internet.");
  if (!URL_APPS_SCRIPT.startsWith("http")) return alert("Primero pega tu URL de Google Apps Script en app.js.");

  const status = document.getElementById("status");
  status.textContent = "Sincronizando pendientes...";
  const restantes = [];

  for (const item of pendientes) {
    try {
      await fetch(URL_APPS_SCRIPT, {
        method: "POST",
        mode: "no-cors",
        body: JSON.stringify(item)
      });
    } catch (err) {
      restantes.push(item);
    }
  }

  pendientes = restantes;
  localStorage.setItem("pendientes", JSON.stringify(pendientes));
  if (pendientes.length === 0) {
    facturas = facturas.map(f => ({ ...f, Estado: "En nube" }));
    localStorage.setItem("facturas", JSON.stringify(facturas));
    status.textContent = "Todas las pendientes se subieron.";
  } else {
    status.textContent = "Quedaron pendientes por error de red.";
  }
  renderLista();
});

function renderLista() {
  const lista = document.getElementById("lista");
  const btnSinc = document.getElementById("btnSincronizar");

  if (pendientes.length > 0) {
    btnSinc.style.display = "block";
    btnSinc.textContent = `Subir ${pendientes.length} pendiente(s) a Google Drive`;
  } else {
    btnSinc.style.display = "none";
  }

  if (facturas.length === 0) {
    lista.textContent = "No hay facturas registradas aún.";
    return;
  }

  lista.innerHTML = facturas.slice(0, 10).map(f =>
    `<div class="item">
      <strong>${f.Proveedor}</strong> — $${Number(f.Valor).toLocaleString("es-CO")}
      ${f.Estado === "Pendiente" ? '<span class="pendiente-tag">Pendiente</span>' : ''}
      <br><small>${f.Fecha} | ${f.Categoria} | ${f.Motivo}</small>
    </div>`
  ).join("");
}

// Exportar a Excel (.xlsx)
document.getElementById("btnExcel").addEventListener("click", () => {
  if (facturas.length === 0) return alert("No hay datos para exportar.");
  const ws = XLSX.utils.json_to_sheet(facturas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Cuentas");
  XLSX.writeFile(wb, "Control_de_Cuentas.xlsx");
});