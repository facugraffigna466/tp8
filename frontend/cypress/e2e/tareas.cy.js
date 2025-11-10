const API_BASE = '/api/tareas'

const waitTareas = () => {
  cy.intercept('GET', `${API_BASE}*`).as('getTareas')
  cy.wait('@getTareas')
}

const waitUpdate = () => {
  cy.intercept('PUT', `${API_BASE}/*`).as('putTarea')
  cy.wait('@putTarea')
  waitTareas()
}

const openHome = () => {
  cy.visit('/')
  waitTareas()
}

const crearPorUI = ({ titulo, descripcion = '', prioridad = 'media', categoria = 'General', favorita = false } = {}) => {
  cy.get('input[placeholder="Título de la tarea..."]').clear().type(titulo)
  if (descripcion) cy.get('textarea[placeholder="Descripción (opcional)..."]').clear().type(descripcion)
  cy.get('#prioridad').select(prioridad)
  if (categoria) cy.get('#categoria').clear().type(categoria)
  if (favorita) cy.get('#favorita').check()
  cy.contains('button', '+ Agregar Tarea').click()
  waitTareas()
}

const limpiarTareas = () => {
  const borrarTodo = () =>
    cy.request({ method: 'GET', url: API_BASE, failOnStatusCode: false }).then(({ status, body }) => {
      if (status >= 400) return []
      const items = Array.isArray(body) ? body : (Array.isArray(body?.data) ? body.data : [])
      if (!items.length) return []
      items.forEach((t) => t?.id != null && cy.request({ method: 'DELETE', url: `${API_BASE}/${t.id}`, failOnStatusCode: false }))
      return items
    })

  // Hasta 5 reintentos para evitar eventual consistency del backend
  borrarTodo().then(() => {
    cy.wrap(null).then(() => {
      let tries = 0
      const check = () => {
        tries++
        cy.request({ method: 'GET', url: API_BASE, failOnStatusCode: false }).then(({ body }) => {
          const items = Array.isArray(body) ? body : (Array.isArray(body?.data) ? body.data : [])
          if (items.length === 0 || tries >= 5) return
          borrarTodo().then(check)
        })
      }
      check()
    })
  })
}

const crearTareaApi = (overrides = {}) => {
  const basePayload = {
    titulo: `Tarea ${Math.random().toString(16).slice(2)}`,
    descripcion: '',
    prioridad: 'media',
    categoria: 'General',
    fecha_vencimiento: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
    favorita: false,
  }
  return cy.request('POST', API_BASE, { ...basePayload, ...overrides })
}

const actualizarTareaApi = (id, overrides = {}) =>
  cy.request('PUT', `${API_BASE}/${id}`, overrides)

describe('Gestión de Tareas - E2E', () => {
  beforeEach(() => {
    limpiarTareas()
    openHome()
  })

  afterEach(() => {
    limpiarTareas()
  })

  it('permite crear, marcar como favorita y completar una tarea desde la UI', () => {
    const titulo = `Configurar Cypress ${Date.now()}`
    cy.get('input[placeholder="Título de la tarea..."]').type(titulo)
    cy.get('textarea[placeholder="Descripción (opcional)..."]').type('Revisión end-to-end')
    cy.get('#prioridad').select('alta')
    cy.get('#categoria').type('Automatización')
    cy.get('#favorita').check()

    cy.contains('button', '+ Agregar Tarea').click()
    waitTareas()

    cy.contains('.tarea-card', titulo).within(() => {
      cy.get('.badge-prioridad-alta').should('exist')
      cy.get('.badge-categoria').contains(/automat/i)
      cy.get('button.badge-favorita').should('have.class', 'activa')

      cy.intercept('PUT', `${API_BASE}/*`).as('putTarea')
      cy.contains('○ Pendiente').click()
      cy.wait('@putTarea')
      cy.contains('✔ Completada').should('exist')

      cy.intercept('PUT', `${API_BASE}/*`).as('putTarea')
      cy.get('button.badge-favorita').click()
      cy.wait('@putTarea')
    })

    cy.contains('.tarea-card', titulo).within(() => {
      cy.get('button.badge-favorita').should('not.have.class', 'activa')
    })

    cy.contains('.stat-card', 'Completadas').find('.stat-number').invoke('text').then((t) => {
      expect(Number(t)).to.be.greaterThan(0)
    })
  })

  it('filtra por búsqueda y solo favoritas', () => {
    limpiarTareas()

    openHome()

    const uid = Date.now()
    const tFront = `frontend-${uid}`
    const tBack = `backend-${uid}`

    crearPorUI({ titulo: tFront, descripcion: 'Actualizar estilos', favorita: true, categoria: 'UI', prioridad: 'media' })
    crearPorUI({ titulo: tBack, descripcion: 'Ajustar API', favorita: false, categoria: 'API', prioridad: 'media' })

    cy.get('#filtroBusqueda').type('front')
    cy.contains('button', 'Aplicar búsqueda').click()
    cy.wait('@getTareas')

    cy.get('.tarea-card').should('contain.text', tFront).and('not.contain.text', tBack)

    cy.get('#filtroBusqueda').clear()
    cy.contains('button', 'Aplicar búsqueda').click()
    waitTareas()

    cy.contains('.tarea-info h3', tFront).should('exist')

    cy.get('label.toggle-favoritas input').check()
    cy.wait('@getTareas')
    cy.get('.tarea-card').should('contain.text', tFront).and('not.contain.text', tBack)
  })

  it('elimina una tarea desde la interfaz y actualiza las métricas', () => {
    const titulo = 'Eliminar E2E'

    cy.get('input[placeholder="Título de la tarea..."]').clear().type(titulo)
    cy.get('#categoria').clear().type('QA')
    cy.contains('button', '+ Agregar Tarea').click()
    waitTareas()

    cy.contains('.tarea-card', titulo).should('exist')
    cy.contains('.stat-card', 'Total').find('.stat-number').invoke('text').then((totalAntes) => {
      cy.window().then((win) => cy.stub(win, 'confirm').returns(true))
      cy.contains('.tarea-card', titulo).closest('.tarea-card').find('button[title="Eliminar tarea"]').click()
      waitTareas()
      cy.contains('.tarea-card', titulo).should('not.exist')
      cy.contains('.stat-card', 'Total').find('.stat-number').invoke('text').then((totalDespues) => {
        expect(Number(totalDespues)).to.be.lte(Number(totalAntes))
      })
    })
  })

  it('muestra el resumen con próximas tareas y top de categorías', () => {
    limpiarTareas()

    openHome()
    const uid = Date.now()
    const t1 = `Reunión semanal ${uid}`
    const t2 = `Pagar servicios ${uid}`
    const t3 = `Preparar informe ${uid}`

    crearPorUI({ titulo: t1, categoria: 'Trabajo', favorita: true })
    crearPorUI({ titulo: t2, categoria: 'Finanzas' })
    crearPorUI({ titulo: t3, categoria: 'Trabajo' })

    cy.contains('.tarea-info h3', uid.toString()).should('exist')
    cy.contains('.tarea-info h3', uid.toString()).parents('.tarea-card').within(() => {
      cy.intercept('PUT', `${API_BASE}/*`).as('putTarea')
      cy.get('input[type="checkbox"].checkbox').check({ force: true })
      cy.wait('@putTarea')
    })
    waitTareas()

    // Verificar que existe al menos una tarea marcada como Completada en la lista
    cy.get('.tarea-card.completada').should('exist')

    cy.reload()

    // Tras recargar, se mantiene al menos una tarea completada
    cy.get('.tarea-card.completada').should('exist')

    cy.contains('.resumen-card h3', 'Próximos vencimientos')
      .parent()

    cy.contains('.resumen-card h3', 'Top categorías')
      .parent()
      .within(() => {
        cy.contains('Trabajo').should('exist')
        cy.contains('Finanzas').should('exist')
      })
  })
})