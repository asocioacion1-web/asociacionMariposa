const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "api", "config", ".env") });
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const rateLimit = require("express-rate-limit");
const paginas = ["login", "noticia", "perfil", "registro"];
const app = express();
app.set("trust proxy", 1);

app.use(cors());
app.use(express.json());

const mensajeLimite = { error: "Demasiados intentos. Esperá 1 minuto." };

const limiteGeneral = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: mensajeLimite,
});

const limiteAdmin = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: mensajeLimite,
});

app.use("/api", limiteGeneral);
app.use("/api/admin", limiteAdmin);

app.get("/api/config", (req, res) => {
  res.json({
    url: process.env.supabase_URL,
    anonKey: process.env.supabase_ANON_KEY,
  });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

const paginasAdmin = {
  noticia: path.join(__dirname, "private", "noticia.html"),
  editar: path.join(__dirname, "private", "editarNoticia.html"),
  panel: path.join(__dirname, "private", "panel.html"),
};

async function obtenerAdmin(req) {
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return null;

  const cabeceras = {
    apikey: process.env.supabase_ANON_KEY,
    Authorization: `Bearer ${token}`,
  };

  const rUsuario = await fetch(`${process.env.supabase_URL}/auth/v1/user`, { headers: cabeceras });
  if (!rUsuario.ok) return null;
  const usuario = await rUsuario.json();

  const rAdmin = await fetch(
    `${process.env.supabase_URL}/rest/v1/admin?select=id&user_id=eq.${encodeURIComponent(usuario.id)}`,
    { headers: cabeceras }
  );
  if (!rAdmin.ok) return null;
  const filas = await rAdmin.json();
  return filas.length > 0 ? usuario : null;
}

async function esAdmin(req) {
  return !!(await obtenerAdmin(req));
}

function servirPaginaAdmin(archivo) {
  return async (req, res) => {
    try {
      if (!(await esAdmin(req))) return res.status(403).json({ error: "No autorizado" });
      res.type("html").send(fs.readFileSync(archivo, "utf8"));
    } catch (error) {
      console.error("Error sirviendo página de admin:", error);
      res.status(500).json({ error: "Error del servidor" });
    }
  };
}

app.get("/api/admin/noticia", servirPaginaAdmin(paginasAdmin.noticia));
app.get("/api/admin/editar-noticia", servirPaginaAdmin(paginasAdmin.editar));
app.get("/api/admin/panel", servirPaginaAdmin(paginasAdmin.panel));

const PANEL_TABLAS = ["galeria", "productos", "historias", "noticias", "destacados"];
const PANEL_NIVELES = {
  ver: ["todos", "logueados", "alumnos", "admin"],
  crear: ["alumnos", "admin"],
  editar: ["alumnos", "admin"],
  borrar: ["alumnos", "admin"],
};

function cabecerasServicio() {
  const llave = process.env.supabase_SERVICE_ROLE_KEY;
  return {
    apikey: llave,
    Authorization: `Bearer ${llave}`,
    "Content-Type": "application/json",
  };
}

app.get("/api/admin/permisos", async (req, res) => {
  try {
    if (!(await esAdmin(req))) return res.status(403).json({ error: "No autorizado" });
    if (!process.env.supabase_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Falta la llave de servicio en el servidor." });
    }

    const cabeceras = cabecerasServicio();
    const [rPermisos, rPoliticas] = await Promise.all([
      fetch(`${process.env.supabase_URL}/rest/v1/panel_permisos?select=tabla,accion,nivel,actualizado_en`, {
        headers: cabeceras,
      }),
      fetch(`${process.env.supabase_URL}/rest/v1/rpc/panel_listar_politicas`, {
        method: "POST",
        headers: cabeceras,
        body: "{}",
      }),
    ]);

    if (!rPermisos.ok || !rPoliticas.ok) {
      console.error("Error leyendo permisos:", await rPermisos.text(), await rPoliticas.text());
      return res.status(500).json({ error: "No se pudieron leer los permisos." });
    }

    res.json({
      permisos: await rPermisos.json(),
      politicas: await rPoliticas.json(),
    });
  } catch (error) {
    console.error("Error en GET /api/admin/permisos:", error);
    res.status(500).json({ error: "Error del servidor" });
  }
});

app.post("/api/admin/permisos", async (req, res) => {
  try {
    const admin = await obtenerAdmin(req);
    if (!admin) return res.status(403).json({ error: "No autorizado" });
    if (!process.env.supabase_SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: "Falta la llave de servicio en el servidor." });
    }

    const { tabla, accion, nivel } = req.body || {};

    if (!PANEL_TABLAS.includes(tabla) || !PANEL_NIVELES[accion] || !PANEL_NIVELES[accion].includes(nivel)) {
      return res.status(400).json({ error: "Datos no válidos." });
    }

    const respuesta = await fetch(`${process.env.supabase_URL}/rest/v1/rpc/panel_aplicar_permiso`, {
      method: "POST",
      headers: cabecerasServicio(),
      body: JSON.stringify({ p_tabla: tabla, p_accion: accion, p_nivel: nivel, p_usuario: admin.id }),
    });

    if (!respuesta.ok) {
      console.error("Error aplicando permiso:", await respuesta.text());
      return res.status(500).json({ error: "No se pudo aplicar el cambio." });
    }

    res.json({ ok: true });
  } catch (error) {
    console.error("Error en POST /api/admin/permisos:", error);
    res.status(500).json({ error: "Error del servidor" });
  }
});

app.use("/assets", express.static(path.join(__dirname, "assets")));
app.use("/public", express.static(path.join(__dirname, "public")));

app.get("/index.html", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});


if (require.main === module) {
  app.listen(3000, () => console.log("Servidor en http://localhost:3000"));
}

module.exports = app;