# Sincronización interna: ESMT noviembre 2026

Este directorio aporta **una propuesta de reemplazo** para `sync.cjs`, no una modificación automática del contenedor privado. El `sync.cjs`, `referencia.json`, `validar.cjs`, Dockerfile y unit de systemd reales no están en este repositorio; contrastarlos antes de integrar.

## Alcance

- Sin cupo fijo de 20: la lista de archivos nace del manifiesto privado, no de una constante.
- Rechazo de rutas peligrosas, duplicados, hashes ausentes, errores HTTP y SHA-256 incorrectos.
- **Validación interna obligatoria**: `TN_SYNC_VALIDATOR` debe señalar un módulo absoluto que exporte `async ({stage,files,revision}) => {}` y utilice el `validar.cjs` original o equivalente sin reducir sus controles. Sin adaptador, el sincronizador falla antes de promover. La interfaz real de `validar.cjs` no está disponible y requiere adaptación.
- Descarga por SHA de commit inmutable, no por `main` móvil.
- Carpeta temporal en `releases/`, verificación completa, publicación por cambio atómico de enlace simbólico `actual`.
- La última versión funcional queda intacta ante fallos previos a la promoción. El enlace `actual` **debe** ser ya un symlink; si es un directorio, detenerse y migrarlo de forma controlada. No borrarlo.
- El manifiesto privado no se incluye en GitHub.

## Parche del manifiesto (no elimina nada)

```sh
node ops/tn-dashboard-sync/patch-manifest.cjs /ruta/privada/referencia.json /ruta/privada/referencia.next.json
```

Revisar el diff entre el original y el nuevo. El script exige conservar `automation/secure-loaders-v1.js` y `thor-duration-history.enc.json`, agrega o corrige `esmt-2026-11.enc.json` y conserva las demás entradas. No cambia el puntero del commit: fijarlo al SHA completo resultante del PR fusionado.

El SHA-256 del archivo ESMT cifrado preparado en esta rama es:

`c24e57cbbd7c21cf3997c7c13f7b65f123c5aa1f0f98e4643776ba623cd8b526`

La estructura de `referencia.json` real puede diferir de los esquemas `files`/`archivos` admitidos aquí. Si no es compatible, adaptar el lector tras inspección; **no** sustituir el manifiesto real por `referencia.delta.json`, que documenta solo el nuevo registro.

## Construcción de localhost/tn-dashboard-sync:1

El cambio es de lógica del sincronizador; no requiere cambiar base de Node ni credenciales por sí mismo. Sí requiere reconstruir la imagen **si la imagen contiene una copia** de `sync.cjs`, y verificar que la receta Dockerfile copia el archivo nuevo al destino esperado. Mantener el comando `podman build`/Dockerfile original en lugar de adivinar sus rutas. Etiqueta existente: `localhost/tn-dashboard-sync:1`.

Conservar copia de la imagen anterior. Ejecutar primero el ciclo manual con una ruta de pruebas y un `actual` symlink de pruebas, y luego usar el servicio y temporizador habituales sin duplicar programaciones.

Ejemplo de comprobaciones tras instalar la imagen verificada:

```sh
systemctl --user start tn-dashboard-sync.service
systemctl --user status tn-dashboard-sync.service --no-pager
journalctl --user -u tn-dashboard-sync.service -n 100 --no-pager
readlink -f /ruta/instalada/actual
sha256sum /ruta/instalada/actual/esmt-2026-11.enc.json
systemctl --user list-timers | grep tn-dashboard-sync
```

Adaptar `--user` al ámbito efectivo de la unidad del servidor. No considerar `READY` en Vercel como comprobación del contenedor local.

## Compatibilidad de navegador

`automation/load-update-v2.js` queda alineado con el bloque correspondiente ya desplegado en `index.html`. La factura cifrada se carga **después del login habitual**, usando `decryptOperationalEnvelopeV1` y comprobando número 1665, noviembre 2026, 13 partidas y total US$ 20.068,55. No se publican datos bancarios ni el PDF.

La envoltura nueva se generó mediante ECDH P-256 + HKDF-SHA256 + AES-256-GCM, con una prueba local de cifrado/descifrado antes de eliminar la clave efímera. No tenemos la contraseña real del dashboard: la **prueba final** es iniciar sesión en el dashboard interno, seleccionar noviembre o acumulado, verificar visualización de la factura y cotejar el total. Ante fallo de apertura, conservar la versión funcional y revisar la consola del cliente; nunca desactivar controles criptográficos.

## Controles pendientes

- Revisar el esquema real del manifiesto y el `sync.cjs` anterior.
- Verificar Dockerfile, volúmenes y ruta `actual` reales.
- Ejecutar test del nuevo sincronizador con manifiesto íntegro de producción.
- Confirmar apertura autenticada de ESMT y cierre exitoso del servicio `tn-dashboard-sync.service`.

No fusionar ni desplegar en servidor sin esas comprobaciones.
