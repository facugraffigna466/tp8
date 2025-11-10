# CI/CD & Deploy Playbook

## 1. Container Registry (ghcr.io)

- Backend image: `ghcr.io/<org>/tp6-tp7-backend`
- Frontend image: `ghcr.io/<org>/tp6-tp7-frontend`
- GitHub Actions usa Buildx para publicar tres tags por ejecución:
  - `runNumber-sha` (p. ej. `42-1a2b3c4d`)
  - `sha-<commit>`
  - `<branch>` (ej. `main`, `develop`)
- Promociones:
  - **QA**: se vuelve a etiquetar el tag principal a `:qa`
  - **PROD**: se vuelve a etiquetar a `:prod`
- No se reutiliza `latest`. Cada despliegue queda ligado a un tag inmutable + promoción.

## 2. GitHub Secrets requeridos

| Nombre | Uso |
| --- | --- |
| `SONAR_TOKEN` | Token personal de SonarCloud con permisos *execute analysis*. |
| `RENDER_QA_BACKEND_DEPLOY_HOOK` | URL de Deploy Hook para el servicio backend QA. |
| `RENDER_QA_FRONTEND_DEPLOY_HOOK` | URL de Deploy Hook para el servicio frontend QA. |
| `RENDER_PROD_BACKEND_DEPLOY_HOOK` | URL de Deploy Hook para el servicio backend PROD. |
| `RENDER_PROD_FRONTEND_DEPLOY_HOOK` | URL de Deploy Hook para el servicio frontend PROD. |
| `QA_BACKEND_HEALTHCHECK_URL` | Endpoint público del healthcheck backend QA (incluye esquema). |
| `QA_FRONTEND_HEALTHCHECK_URL` | Endpoint público del healthcheck frontend QA. |
| `PROD_BACKEND_HEALTHCHECK_URL` | Endpoint público del healthcheck backend PROD. |
| `PROD_FRONTEND_HEALTHCHECK_URL` | Endpoint público del healthcheck frontend PROD. |

> Recomendado: definirlos como **Organization secrets** o como **Environment secrets** (`qa`, `prod`) para heredar automáticamente.

## 3. Render.com

### QA
- Servicios: `tasker-qa-api` y `tasker-qa-web` (tipo **Web Service** → Runtime **Docker**).
- Plan: `Starter` (0.5 vCPU, 512 MB RAM, 1 instancia). Sin autoscaling.
- Imagen de origen: `ghcr.io/<org>/tp6-tp7-*-:qa`.
- Variables:
  - Backend: `PORT=3001`, `NODE_ENV=production`, `DB_PATH=/var/data/database.sqlite`.
  - Frontend: `API_URL=https://tasker-qa-api.onrender.com`.
- Healthcheck:
  - Backend: `/health` (usar Render healthcheck path).
  - Frontend: `/healthz` (expuesto en Nginx).
- Deploy Hook (Render dashboard → Service → Settings → Deploy Hooks) copiar a secrets.

### PROD
- Servicios: `tasker-prod-api` y `tasker-prod-web` (independientes de QA).
- Plan: `Standard` (1 vCPU, 1 GB RAM) con autoscaling 2 → 4 instancias.
- Imagen de origen: `ghcr.io/<org>/tp6-tp7-*-:prod`.
- Variables:
  - Backend: `PORT=3001`, `NODE_ENV=production`, `DB_PATH=/var/data/database.sqlite`, `RATE_LIMIT_MAX=200`.
  - Frontend: `API_URL=https://tasker-prod-api.onrender.com`, `LOG_LEVEL=info`.
- Healthcheck:
  - Backend: `/health` (Render) con timeout custom 30 s.
  - Frontend: `/healthz`.
- Alertas: habilitar notificaciones email/Slack para fallos de deploy.

## 4. GitHub Actions Workflow (`.github/workflows/cicd.yml`)

### Jobs

1. **build**
   - Ejecuta Jest y Vitest con cobertura → sube artifacts.
   - Lanza análisis SonarCloud (requiere `SONAR_TOKEN`).
   - Build & push de imágenes multi-stage a ghcr.io.
   - Exporta tag final `runNumber-sha` para promociones.

2. **qa**
   - `needs: build` y `environment: qa` (sin aprobación manual).
   - Retag de imágenes (`:qa`) y push.
   - Trigger Render QA via deploy hooks.
   - Healthcheck backend/frontend con retries (30 intentos).

3. **prod**
   - `needs: qa` y `environment: prod` (configurar reviewers → approval gate).
   - Retag de imágenes (`:prod`) y push.
   - Trigger Render PROD via deploy hooks.
   - Healthcheck extendido (60 intentos).

### Eventos
- `push` y `pull_request` en `main` y `develop`.
- `workflow_dispatch` para ejecuciones manuales (útil para re-deploy).

### Requerimientos adicionales
- Configurar Environment `qa` y `prod` en GitHub → asociar secrets/variables si se prefiere.
- Habilitar *Required reviewers* en `prod` para forzar aprobación.
- Conectar SonarCloud → repositorio GitHub (`sonar-project.properties` ya configurado).

## 5. Flujo de promoción

1. Desarrollador hace push → job build genera imágenes y ejecuta QA job.
2. Render QA se actualiza con tag `qa` y se valida salud automáticamente.
3. QA aprueba funcionalidad → reviewer aprueba environment `prod`.
4. Job `prod` reutiliza la misma imagen (`runNumber-sha`) y la etiqueta como `prod`.
5. Render PROD se actualiza; healthcheck debe pasar. Si falla, el job marca error y no cierra el deployment.

## 6. Troubleshooting rápido

- **Healthcheck falla**: revisar logs en Render → Logs → buscar 5xx. Validar secrets `*_HEALTHCHECK_URL`.
- **Deploy hook 401**: regenerar hook y actualizar secreto. Hooks expiran si se rota el secret panel.
- **SonarCloud falla**: confirmar que `SONAR_TOKEN` pertenezca a una cuenta con acceso al proyecto y que no esté revocado.
- **Imagen no encontrada en Render**: asegurar que servicio apunte a tag `qa`/`prod` y que Acción haya hecho push (ver pestaña Packages en repo).

