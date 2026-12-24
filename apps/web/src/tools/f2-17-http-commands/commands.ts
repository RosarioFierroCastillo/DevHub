import type { L } from '@/core/schema/schemaTool';

export type ParamKind = 'path' | 'name' | 'int' | 'host';
export interface CommandParam {
  key: 'a' | 'b' | 'n';
  kind: ParamKind;
  label: L;
  min?: number;
  max?: number;
}
export interface CommandTemplate {
  id: string;
  shell: 'cmd' | 'powershell';
  title: L;
  params: CommandParam[];
  /** Receives already validated and quoted arguments */
  build: (p: { a: string; b: string; n: number }) => string;
  warnings?: L[];
}

const SRC: CommandParam = { key: 'a', kind: 'path', label: ['Carpeta de origen', 'Source folder'] };
const DST: CommandParam = { key: 'b', kind: 'path', label: ['Carpeta de destino', 'Destination folder'] };
const FOLDER: CommandParam = { key: 'a', kind: 'path', label: ['Carpeta', 'Folder'] };
const SERVICE: CommandParam = { key: 'a', kind: 'name', label: ['Nombre del servicio', 'Service name'] };
const count = (label: L, min: number, max: number): CommandParam => ({ key: 'n', kind: 'int', label, min, max });
const ADMIN: L = ['Necesita una consola abierta como administrador.', 'Needs a console opened as administrator.'];

export const COMMANDS: CommandTemplate[] = [
  { id: 'robocopy-preview', shell: 'cmd', title: ['Robocopy: simular copia', 'Robocopy: preview copy'], params: [SRC, DST], build: (p) => `robocopy ${p.a} ${p.b} /E /L /NP`, warnings: [['/L solo muestra lo que haría; no copia nada.', '/L only lists what would happen; nothing is copied.']] },
  { id: 'robocopy-copy', shell: 'cmd', title: ['Robocopy: copiar sin borrar', 'Robocopy: copy without deleting'], params: [SRC, DST, count(['Reintentos', 'Retries'], 0, 100)], build: (p) => `robocopy ${p.a} ${p.b} /E /COPY:DAT /DCOPY:T /R:${p.n} /W:5 /NP`, warnings: [['Sobrescribe en el destino los archivos que sean distintos.', 'Overwrites differing files at the destination.'], ['Los códigos de salida 0 a 7 no son errores en Robocopy.', 'Exit codes 0 to 7 are not errors in Robocopy.']] },
  { id: 'robocopy-mirror', shell: 'cmd', title: ['Robocopy: espejo (simulado)', 'Robocopy: mirror (preview)'], params: [SRC, DST], build: (p) => `robocopy ${p.a} ${p.b} /MIR /R:3 /W:5 /NP /L`, warnings: [['PELIGRO: /MIR borra del destino todo lo que no exista en el origen. El comando incluye /L para simular; quítalo solo después de revisar la lista.', 'DANGER: /MIR deletes everything at the destination that is not in the source. The command includes /L to preview; remove it only after reviewing the list.']] },
  { id: 'robocopy-newer', shell: 'cmd', title: ['Robocopy: archivos recientes', 'Robocopy: recent files'], params: [SRC, DST, count(['Días', 'Days'], 1, 1899)], build: (p) => `robocopy ${p.a} ${p.b} /E /MAXAGE:${p.n} /R:3 /W:5 /NP` },
  { id: 'cmd-dns-flush', shell: 'cmd', title: ['Vaciar caché DNS', 'Flush DNS cache'], params: [], build: () => 'ipconfig /flushdns' },
  { id: 'cmd-trace', shell: 'cmd', title: ['Trazar ruta a un equipo', 'Trace route to a host'], params: [{ key: 'a', kind: 'host', label: ['Equipo', 'Host'] }], build: (p) => `tracert -d ${p.a}` },
  { id: 'cmd-tasks', shell: 'cmd', title: ['Listar procesos y servicios', 'List processes and services'], params: [], build: () => 'tasklist /svc' },
  { id: 'cmd-system', shell: 'cmd', title: ['Información del sistema', 'System information'], params: [], build: () => 'systeminfo' },
  { id: 'cmd-sfc', shell: 'cmd', title: ['Verificar archivos de Windows', 'Verify Windows files'], params: [], build: () => 'sfc /verifyonly', warnings: [ADMIN, ['Solo verifica; no repara.', 'It only verifies; it does not repair.']] },
  { id: 'cmd-tree', shell: 'cmd', title: ['Árbol de carpetas', 'Folder tree'], params: [FOLDER], build: (p) => `tree ${p.a} /F /A` },
  { id: 'ps-disk', shell: 'powershell', title: ['Espacio en discos', 'Disk space'], params: [], build: () => "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Select-Object DeviceID, @{n='LibreGB';e={[math]::Round($_.FreeSpace/1GB,1)}}, @{n='TotalGB';e={[math]::Round($_.Size/1GB,1)}}" },
  { id: 'ps-uptime', shell: 'powershell', title: ['Tiempo encendido', 'System uptime'], params: [], build: () => '(Get-Date) - (Get-CimInstance Win32_OperatingSystem).LastBootUpTime' },
  { id: 'ps-service', shell: 'powershell', title: ['Estado de un servicio', 'Service status'], params: [SERVICE], build: (p) => `Get-Service -Name ${p.a} | Format-List Name, DisplayName, Status, StartType` },
  { id: 'ps-restart-service', shell: 'powershell', title: ['Reiniciar servicio (simulado)', 'Restart service (preview)'], params: [SERVICE], build: (p) => `Restart-Service -Name ${p.a} -WhatIf`, warnings: [['-WhatIf solo simula. Al quitarlo, el servicio se interrumpe.', '-WhatIf only previews. Removing it interrupts the service.'], ADMIN] },
  { id: 'ps-events', shell: 'powershell', title: ['Errores recientes del sistema', 'Recent system errors'], params: [count(['Cantidad', 'Count'], 1, 1000)], build: (p) => `Get-WinEvent -FilterHashtable @{LogName='System'; Level=1,2} -MaxEvents ${p.n} | Select-Object TimeCreated, Id, ProviderName, Message` },
  { id: 'ps-top', shell: 'powershell', title: ['Procesos que usan más memoria', 'Processes using most memory'], params: [count(['Cantidad', 'Count'], 1, 100)], build: (p) => `Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First ${p.n} Name, Id, @{n='MB';e={[math]::Round($_.WorkingSet64/1MB)}}` },
  { id: 'ps-large', shell: 'powershell', title: ['Archivos más grandes', 'Largest files'], params: [FOLDER, count(['Cantidad', 'Count'], 1, 1000)], build: (p) => `Get-ChildItem -LiteralPath ${p.a} -Recurse -File -ErrorAction SilentlyContinue | Sort-Object Length -Descending | Select-Object -First ${p.n} FullName, @{n='MB';e={[math]::Round($_.Length/1MB,2)}}` },
  { id: 'ps-old', shell: 'powershell', title: ['Archivos sin cambios recientes', 'Files not changed recently'], params: [FOLDER, count(['Días sin cambios', 'Days unchanged'], 1, 36500)], build: (p) => `Get-ChildItem -LiteralPath ${p.a} -Recurse -File | Where-Object LastWriteTime -lt (Get-Date).AddDays(-${p.n}) | Select-Object FullName, LastWriteTime, Length` },
  { id: 'ps-zip', shell: 'powershell', title: ['Comprimir carpeta en ZIP', 'Compress folder to ZIP'], params: [FOLDER, { key: 'b', kind: 'path', label: ['Archivo ZIP de destino', 'Destination ZIP file'] }], build: (p) => `Compress-Archive -LiteralPath ${p.a} -DestinationPath ${p.b}`, warnings: [['No sobrescribe: falla si el ZIP ya existe.', 'It does not overwrite: it fails if the ZIP exists.']] },
  { id: 'ps-port', shell: 'powershell', title: ['Probar un puerto remoto', 'Test a remote port'], params: [{ key: 'a', kind: 'host', label: ['Equipo', 'Host'] }, count(['Puerto', 'Port'], 1, 65535)], build: (p) => `Test-NetConnection -ComputerName ${p.a} -Port ${p.n}` },
];
