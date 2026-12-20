export interface F105Sample {
  id: string;
  labelKey: string;
  tableName: string;
  dialect: 'postgresql' | 'sqlserver';
  rawText: string;
}

export const F105_SAMPLES: F105Sample[] = [
  {
    id: 'pg-sensors-tsv',
    labelKey: 'f105.sample.pgSensors',
    tableName: 'public.catalogo_sensores',
    dialect: 'postgresql',
    rawText: [
      'codigo_nodo\tubicacion\ttemperatura_max\tactivo\tfecha_instalacion\tobservaciones',
      'SNS-101\tPlanta Norte — Módulo A\t78.45\ttrue\t2026-02-14\tCalibrado por O\'Connor',
      'SNS-102\tAlmacén Sur\t64.00\ttrue\t2026-02-18\t',
      'SNS-103\tSala de Control Central\t52.10\tfalse\t2026-03-01\tNULL',
      'SNS-104\tEstación Hidráulica 4\t81.90\ttrue\t2026-03-05\tRevisión semestral pendiente',
    ].join('\n'),
  },
  {
    id: 'mssql-inventory-csv',
    labelKey: 'f105.sample.mssqlInventory',
    tableName: 'dbo.ArticulosAlmacen',
    dialect: 'sqlserver',
    rawText: [
      'id_articulo,descripcion,existencia,costo_unitario,habilitado,ultima_entrada',
      '1001,"Válvula cerámica 3/4""",45,189.50,true,2026-01-20',
      '1002,"Filtro de carbón D\'Artagnan",12,340.00,true,2026-01-25',
      '1003,"Empaque térmico estándar",0,24.75,false,NULL',
      '1004,"Conector inoxidable M12",120,58.90,true,',
    ].join('\n'),
  },
];
