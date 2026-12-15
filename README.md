# Loopa Cube Project Gallery

https://github.com/Bryan1085/Prueba-ecosistema-loopa.git

este es un repositorio de GitHub que quiero migrar aqui, ábrelo, reprodúcelo y despues continuamos haciendo cambios

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a48f8c25-8bee-490a-bb6a-30e195469a78).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## LOOPA CODE Web (prototipo)

Inicia el servidor de desarrollo y abre `/code` para usar la página web independiente de LOOPA CODE. El prototipo genera las formas que reconoce el motor local, muestra una vista previa 3D y exporta un paquete JSON validado que se puede copiar a LOOPA Suite desde **LOOPA CODE → Importar código**.

El contrato del servidor para generación online está en `POST /api/code/generate`; consulta `GET /api/code/status` para saber si hay un proveedor configurado. Para desarrollo local, copia `.env.example` a `.env` y agrega tu clave de Google AI Studio en `GEMINI_API_KEY`; el modelo predeterminado es `gemini-3.5-flash-lite` y se puede cambiar con `LOOPA_CODE_GEMINI_MODEL`. La clave se usa únicamente en el servidor. En despliegues de producción, la generación online permanece desactivada hasta implementar autenticación y límites de uso. Cuando Gemini está activo, las imágenes de referencia se envían al proveedor; sin proveedor se quedan en el navegador. Las cuentas y los enlaces compartidos tampoco están activados. No configures claves de IA en variables `VITE_*` del cliente.

Antes de habilitar un proveedor en una web pública, añade autenticación, límites de uso y controles de coste en el servidor.

## Vercel preview

The Vercel deployment serves the built app and its API/WebSocket routes. Companion and project-sync sessions use Redis so multiple function instances can share device state. Configure `REDIS_URL` in the Vercel **Preview** environment before deploying a preview; keep it out of source control and local logs.

Run `vercel` from the linked project directory to create a preview. Test that preview before using `vercel --prod`; production deployment is a separate, explicit step. If Vercel Deployment Protection is enabled, each device must be authenticated to access the preview.

## Importar ficha técnica de IA

LOOPA puede importar el JSON descargado por `LOOPA-AI-Prototype` mediante el menú **Archivo → IMPORTAR**.

La ficha debe contener dimensiones positivas en `width`, `depth` y `height`. Las unidades admitidas son `mm`, `cm`, `m` e `in`. El importador crea una caja con esas medidas y usa `name` como nombre del objeto.

Actualmente el prototipo genera cajas paramétricas. Las formas complejas deben convertirse en operaciones más específicas antes de importar.
