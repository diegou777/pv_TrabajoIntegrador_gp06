import bcrypt from "bcryptjs";

const API_URL = "https://fakestoreapi.com/users";
const STORAGE_CLIENTES_CREADOS = "clientes_creados";
const STORAGE_ULTIMO_ID = "clientes_ultimo_id";

const sinCredenciales = (cliente) => {
  const copia = { ...cliente };

  delete copia.password;
  delete copia.passwordHash;

  return copia;
};

// Guardar clientes locales
const guardarClientesCreadosLocal = (clientes) => {
  localStorage.setItem(
    STORAGE_CLIENTES_CREADOS,
    JSON.stringify(clientes)
  );
};

// Obtener clientes creados localmente
const obtenerClientesCreadosLocal = () => {
  const guardados = localStorage.getItem(
    STORAGE_CLIENTES_CREADOS
  );

  if (!guardados) return [];

  const clientes = JSON.parse(guardados);

  if (clientes.some((cliente) => "password" in cliente)) {
    const clientesSeguros = clientes.map((cliente) => {
      const copia = { ...cliente };
      delete copia.password;
      return copia;
    });

    guardarClientesCreadosLocal(clientesSeguros);

    return clientesSeguros;
  }

  return clientes;
};

const generarNuevoId = (clientesApi, clientesLocales) => {
  const eliminados = JSON.parse(
    localStorage.getItem("clientes_eliminados") || "[]"
  );

  const ids = [...clientesApi, ...clientesLocales].map(
    (cliente) => Number(cliente.id)
  );

  const idsEliminados = eliminados.map((item) =>
    Number(typeof item === "number" ? item : item.id)
  );

  const ultimoId = Number(
    localStorage.getItem(STORAGE_ULTIMO_ID) || 0
  );

  return Math.max(
    0,
    ultimoId,
    ...ids,
    ...idsEliminados
  ) + 1;
};

// Obtener todos los clientes
export const obtenerClientes = async () => {
  const respuesta = await fetch(API_URL);

  if (!respuesta.ok) {
    throw new Error(
      "No se pudieron obtener los clientes."
    );
  }

  const clientesApi = await respuesta.json();
  const clientesLocales = obtenerClientesCreadosLocal();

  const listaCompleta = [
    ...clientesApi,
    ...clientesLocales
  ];

  return listaCompleta
    .map(sinCredenciales)
    .sort((a, b) => Number(a.id) - Number(b.id));
};

// Obtener un cliente por ID
export const obtenerClientePorId = async (id) => {
  const idNumerico = Number(id);
  const clientesLocales = obtenerClientesCreadosLocal();

  const clienteLocal = clientesLocales.find(
    (cliente) => Number(cliente.id) === idNumerico
  );

  if (clienteLocal) {
    return sinCredenciales(clienteLocal);
  }

  const respuesta = await fetch(`${API_URL}/${id}`);

  if (!respuesta.ok) {
    throw new Error(
      "No se pudo obtener la información del cliente."
    );
  }

  const clienteApi = await respuesta.json();

  return clienteApi
    ? sinCredenciales(clienteApi)
    : null;
};

// Crear un nuevo cliente
export const crearCliente = async (cliente) => {
  if (
    new TextEncoder().encode(cliente.password).length > 72
  ) {
    throw new Error("La contraseña es demasiado larga.");
  }

  // Generar el hash de la contraseña
  const passwordHash = await bcrypt.hash(
    cliente.password,
    12
  );

  const datosPublicos = sinCredenciales(cliente);

  const respuesta = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...datosPublicos,
      password: "demo-only",
    }),
  });

  if (!respuesta.ok) {
    throw new Error("No se pudo registrar el cliente.");
  }

  // Obtener clientes existentes
  const respuestaClientes = await fetch(API_URL);

  if (!respuestaClientes.ok) {
    throw new Error(
      "No se pudieron obtener los clientes."
    );
  }

  const clientesApi = await respuestaClientes.json();
  const clientesLocales = obtenerClientesCreadosLocal();

  // Crear el cliente con el hash
  const nuevoCliente = {
    ...datosPublicos,
    passwordHash,
    id: generarNuevoId(clientesApi, clientesLocales),
  };

  // Incorporar el cliente a la lista local
  const nuevaListaLocal = [
    ...clientesLocales,
    nuevoCliente
  ].sort((a, b) => Number(a.id) - Number(b.id));

  // Guardar los clientes locales
  guardarClientesCreadosLocal(nuevaListaLocal);

  // Guardar el último ID utilizado
  localStorage.setItem(
    STORAGE_ULTIMO_ID,
    String(nuevoCliente.id)
  );

  // Devolver el cliente sin sus credenciales
  return sinCredenciales(nuevoCliente);
};

// Eliminar un cliente local o de FakeStoreAPI
export const eliminarClientePorId = async (id) => {
  const idNumerico = Number(id);
  const clientesLocales = obtenerClientesCreadosLocal();

  // Buscar si el cliente existe localmente
  const clienteLocal = clientesLocales.find(
    (cliente) => Number(cliente.id) === idNumerico
  );

  // Si existe localmente, eliminarlo de localStorage
  if (clienteLocal) {
    const ultimoId = Number(
      localStorage.getItem(STORAGE_ULTIMO_ID) || 0
    );

    // Conservar el ID para no reutilizarlo
    localStorage.setItem(
      STORAGE_ULTIMO_ID,
      String(Math.max(ultimoId, idNumerico))
    );

    // Crear un arreglo sin el cliente eliminado
    const clientesActualizados = clientesLocales.filter(
      (cliente) => Number(cliente.id) !== idNumerico
    );

    // Guardar la lista actualizada
    guardarClientesCreadosLocal(clientesActualizados);

    return { id: idNumerico };
  }

  const respuesta = await fetch(`${API_URL}/${id}`, {
    method: "DELETE",
  });

  if (!respuesta.ok) {
    throw new Error("No se pudo eliminar el cliente.");
  }

  return { id: idNumerico };
};
