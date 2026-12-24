import type { L } from '@/core/schema/schemaTool';

export type BuilderShell = 'bash' | 'powershell' | 'cmd';
export type ParamType = 'path' | 'host' | 'user' | 'text' | 'glob' | 'url' | 'port' | 'int' | 'time' | 'name';
export interface OpParam {
  key: string;
  type: ParamType;
  label: L;
  optional?: boolean;
  min?: number;
  max?: number;
  example: string;
}
export interface OpFlag {
  key: string;
  label: L;
  default?: boolean;
}
export interface Operation {
  id: string;
  shell: BuilderShell;
  title: L;
  params: OpParam[];
  flags?: OpFlag[];
  /** p: quoted values ('' when an optional one is empty). f: active flags. */
  build: (p: Record<string, string>, f: Record<string, boolean>) => Array<string | false>;
  warnings?: L[];
}

const p = (key: string, type: ParamType, label: L, example: string, extra: Partial<OpParam> = {}): OpParam => ({ key, type, label, example, ...extra });
const flag = (key: string, label: L, on = false): OpFlag => ({ key, label, default: on });
const REVIEW: L = ['Incluye modo de simulación. Revisa la lista antes de quitarlo.', 'Includes preview mode. Review the list before removing it.'];

export const OPERATIONS: Operation[] = [
  {
    id: 'find', shell: 'bash', title: ['Buscar archivos', 'Find files'],
    params: [p('dir', 'path', ['Carpeta', 'Folder'], '/var/log'), p('name', 'glob', ['Nombre o patrón', 'Name or pattern'], '*.log', { optional: true }), p('days', 'int', ['Modificados hace más de (días)', 'Modified more than (days) ago'], '30', { optional: true, min: 0, max: 36500 }), p('mb', 'int', ['Mayores que (MiB)', 'Larger than (MiB)'], '100', { optional: true, min: 1, max: 1_000_000 })],
    flags: [flag('icase', ['Ignorar mayúsculas', 'Ignore case']), flag('size', ['Mostrar tamaño y fecha', 'Show size and date'], true)],
    build: (v, f) => ['find', v.dir!, '-type f', v.name! && `${f.icase ? '-iname' : '-name'} ${v.name}`, v.days! && `-mtime +${v.days}`, v.mb! && `-size +${v.mb}M`, f.size! && '-exec ls -lh {} +'],
  },
  {
    id: 'grep', shell: 'bash', title: ['Buscar texto en archivos', 'Search text in files'],
    params: [p('text', 'text', ['Texto', 'Text'], 'error grave'), p('dir', 'path', ['Carpeta', 'Folder'], '/var/log'), p('glob', 'glob', ['Solo archivos', 'Only files'], '*.log', { optional: true })],
    flags: [flag('icase', ['Ignorar mayúsculas', 'Ignore case'], true), flag('files', ['Solo nombres de archivo', 'File names only'])],
    build: (v, f) => ['grep -rFn', f.icase! && '-i', f.files! && '-l', v.glob! && `--include=${v.glob}`, `-- ${v.text}`, v.dir!],
  },
  {
    id: 'tar', shell: 'bash', title: ['Comprimir carpeta (tar.gz)', 'Compress folder (tar.gz)'],
    params: [p('out', 'path', ['Archivo de destino', 'Destination file'], '/respaldo/web.tar.gz'), p('parent', 'path', ['Carpeta que contiene el origen', 'Parent folder of the source'], '/srv'), p('name', 'name', ['Nombre de la carpeta', 'Folder name'], 'web')],
    build: (v) => ['tar -czvf', v.out!, '-C', v.parent!, `-- ${v.name}`],
    warnings: [['Sobrescribe el archivo de destino si ya existe.', 'Overwrites the destination file if it exists.']],
  },
  {
    id: 'rsync', shell: 'bash', title: ['Sincronizar por SSH (rsync)', 'Sync over SSH (rsync)'],
    params: [p('src', 'path', ['Origen local', 'Local source'], '/srv/web/'), p('user', 'user', ['Usuario remoto', 'Remote user'], 'deploy'), p('host', 'host', ['Servidor', 'Server'], 'servidor.example.test'), p('dst', 'path', ['Destino remoto', 'Remote destination'], '/srv/web/'), p('port', 'port', ['Puerto SSH', 'SSH port'], '22', { optional: true })],
    flags: [flag('delete', ['Borrar en el destino lo que no exista en el origen', 'Delete at destination what is not in the source'])],
    build: (v, f) => ['rsync -avz --dry-run', f.delete! && '--delete', v.port! && `-e 'ssh -p ${v.port}'`, `-- ${v.src}`, `${v.user}@${v.host}:${v.dst}`],
    warnings: [REVIEW, ['La diagonal final del origen cambia el resultado: con ella copia el contenido, sin ella copia la carpeta.', 'The trailing slash on the source matters: with it the contents are copied, without it the folder is.']],
  },
  {
    id: 'ssh-tunnel', shell: 'bash', title: ['Túnel SSH a un servicio', 'SSH tunnel to a service'],
    params: [p('local', 'port', ['Puerto local', 'Local port'], '15432'), p('target', 'host', ['Equipo de destino', 'Target host'], 'db.interno.test'), p('remote', 'port', ['Puerto de destino', 'Target port'], '5432'), p('user', 'user', ['Usuario SSH', 'SSH user'], 'ana'), p('host', 'host', ['Servidor SSH', 'SSH server'], 'puente.example.test')],
    build: (v) => ['ssh -N', `-L 127.0.0.1:${v.local}:${v.target}:${v.remote}`, `-- ${v.user}@${v.host}`],
    warnings: [['El túnel queda abierto hasta que lo detengas con Ctrl+C. Úsalo solo en equipos autorizados.', 'The tunnel stays open until you stop it with Ctrl+C. Use it only on authorized hosts.']],
  },
  {
    id: 'journal', shell: 'bash', title: ['Ver registro de un servicio', 'View service logs'],
    params: [p('unit', 'name', ['Servicio', 'Service'], 'nginx.service'), p('lines', 'int', ['Últimas líneas', 'Last lines'], '200', { min: 1, max: 100_000 })],
    flags: [flag('follow', ['Seguir en vivo', 'Follow live']), flag('errors', ['Solo errores', 'Errors only'])],
    build: (v, f) => [`journalctl --unit=${v.unit}`, `-n ${v.lines}`, f.errors! && '-p err', f.follow ? '-f' : '--no-pager'],
  },
  {
    id: 'curl-time', shell: 'bash', title: ['Medir respuesta de un sitio', 'Measure site response'],
    params: [p('url', 'url', ['Dirección', 'URL'], 'https://www.example.test/'), p('max', 'int', ['Tiempo límite (s)', 'Timeout (s)'], '15', { min: 1, max: 600 })],
    flags: [flag('follow', ['Seguir redirecciones', 'Follow redirects'])],
    build: (v, f) => ['curl -sS -o /dev/null', f.follow! && '-L', `--max-time ${v.max}`, "-w 'HTTP %{http_code}  DNS %{time_namelookup}s  TLS %{time_appconnect}s  Total %{time_total}s\\n'", `-- ${v.url}`],
  },
  {
    id: 'ps-files', shell: 'powershell', title: ['Buscar archivos con filtros', 'Find files with filters'],
    params: [p('dir', 'path', ['Carpeta', 'Folder'], 'C:\\Datos'), p('name', 'glob', ['Nombre o patrón', 'Name or pattern'], '*.xlsx', { optional: true }), p('days', 'int', ['Modificados hace más de (días)', 'Modified more than (days) ago'], '30', { optional: true, min: 0, max: 36500 }), p('mb', 'int', ['Mayores que (MB)', 'Larger than (MB)'], '10', { optional: true, min: 1, max: 1_000_000 }), p('csv', 'path', ['Guardar en CSV', 'Save to CSV'], 'C:\\Datos\\lista.csv', { optional: true })],
    flags: [flag('recurse', ['Incluir subcarpetas', 'Include subfolders'], true)],
    build: (v, f) => [`Get-ChildItem -LiteralPath ${v.dir} -File`, v.name! && `-Filter ${v.name}`, f.recurse! && '-Recurse', v.days! && `| Where-Object LastWriteTime -lt (Get-Date).AddDays(-${v.days})`, v.mb! && `| Where-Object Length -gt ${v.mb}MB`, '| Select-Object FullName, Length, LastWriteTime', v.csv! && `| Export-Csv -LiteralPath ${v.csv} -NoTypeInformation -Encoding UTF8 -NoClobber`],
    warnings: [['El CSV no se sobrescribe si ya existe.', 'The CSV is not overwritten if it exists.']],
  },
  {
    id: 'ps-clean', shell: 'powershell', title: ['Limpiar archivos antiguos (simulado)', 'Clean old files (preview)'],
    params: [p('dir', 'path', ['Carpeta', 'Folder'], 'C:\\Logs'), p('name', 'glob', ['Nombre o patrón', 'Name or pattern'], '*.log'), p('days', 'int', ['Más antiguos que (días)', 'Older than (days)'], '90', { min: 1, max: 36500 })],
    build: (v) => [`Get-ChildItem -LiteralPath ${v.dir} -File -Filter ${v.name}`, `| Where-Object LastWriteTime -lt (Get-Date).AddDays(-${v.days})`, '| Remove-Item -WhatIf'],
    warnings: [['PELIGRO: sin -WhatIf borra los archivos de forma permanente.', 'DANGER: without -WhatIf it permanently deletes the files.'], REVIEW],
  },
  {
    id: 'ps-events', shell: 'powershell', title: ['Consultar eventos de Windows', 'Query Windows events'],
    params: [p('log', 'name', ['Registro', 'Log'], 'Application'), p('hours', 'int', ['Últimas horas', 'Last hours'], '24', { min: 1, max: 8760 }), p('id', 'int', ['ID de evento', 'Event ID'], '1000', { optional: true, min: 0, max: 65535 })],
    flags: [flag('errors', ['Solo errores y críticos', 'Errors and critical only'], true)],
    build: (v, f) => [`Get-WinEvent -FilterHashtable @{LogName=${v.log}; StartTime=(Get-Date).AddHours(-${v.hours})${f.errors ? '; Level=1,2' : ''}${v.id ? `; Id=${v.id}` : ''}}`, '| Select-Object TimeCreated, Id, ProviderName, LevelDisplayName, Message'],
  },
  {
    id: 'ps-share', shell: 'powershell', title: ['Revisar permisos de una carpeta', 'Review folder permissions'],
    params: [p('dir', 'path', ['Carpeta', 'Folder'], 'C:\\Compartido')],
    build: (v) => [`(Get-Acl -LiteralPath ${v.dir}).Access`, '| Select-Object IdentityReference, FileSystemRights, AccessControlType, IsInherited'],
  },
  {
    id: 'cmd-robocopy', shell: 'cmd', title: ['Robocopy con opciones', 'Robocopy with options'],
    params: [p('src', 'path', ['Origen', 'Source'], 'C:\\Datos'), p('dst', 'path', ['Destino', 'Destination'], 'D:\\Respaldo'), p('threads', 'int', ['Hilos', 'Threads'], '8', { optional: true, min: 1, max: 128 }), p('log', 'path', ['Archivo de registro', 'Log file'], 'C:\\Logs\\copia.txt', { optional: true })],
    flags: [flag('sub', ['Incluir subcarpetas', 'Include subfolders'], true), flag('restart', ['Reanudar copias interrumpidas', 'Resume interrupted copies'])],
    build: (v, f) => [`robocopy ${v.src} ${v.dst}`, f.sub! && '/E', f.restart! && '/Z', v.threads! && `/MT:${v.threads}`, '/R:3 /W:5 /NP', v.log! && `/LOG+:${v.log}`, '/L'],
    warnings: [['/L solo simula. Quítalo después de revisar la lista.', '/L only previews. Remove it after reviewing the list.']],
  },
  {
    id: 'cmd-schtasks', shell: 'cmd', title: ['Programar una tarea diaria', 'Schedule a daily task'],
    params: [p('name', 'name', ['Nombre de la tarea', 'Task name'], 'Respaldo diario'), p('prog', 'path', ['Programa o script', 'Program or script'], 'C:\\Scripts\\respaldo.cmd'), p('time', 'time', ['Hora (HH:MM)', 'Time (HH:MM)'], '02:30')],
    build: (v) => [`schtasks /Create /SC DAILY /TN ${v.name}`, `/TR ${v.prog}`, `/ST ${v.time}`],
    warnings: [['Crea la tarea con tu usuario actual. Si ya existe, pedirá confirmación.', 'Creates the task under your current user. It asks for confirmation if it exists.']],
  },
];
