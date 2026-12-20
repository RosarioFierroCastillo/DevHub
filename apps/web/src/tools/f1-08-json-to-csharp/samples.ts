import type { JsonToCSharpOptions } from './schema';

export interface JsonToCSharpSample {
  id: string;
  labelKey: string;
  json: string;
  options: Partial<JsonToCSharpOptions>;
}

export const JSON_TO_CSHARP_SAMPLES: readonly JsonToCSharpSample[] = [
  {
    id: 'order-payload',
    labelKey: 'f108.sample.orderPayload',
    options: {
      rootClassName: 'OrderPayload',
      namespaceName: 'Generated.Models',
      serializer: 'System.Text.Json',
      useRecords: false,
      useNullableReferenceTypes: true,
      sealClasses: true,
      numberDecimalAsDecimal: true,
    },
    json: JSON.stringify(
      {
        order_id: '550e8400-e29b-41d4-a716-446655440000',
        '$type': 'standard-order',
        class: 'priority-shipment',
        '123-reference': 'ORD-2026-0042',
        created_at: '2026-04-12T18:30:00Z',
        is_verified: true,
        discount_notes: null,
        total_amount: 1450.75,
        customer: {
          customer_id: 9012,
          display_name: 'Elena Morales',
          email: 'elena.morales@ejemplo.invalid',
        },
        line_items: [
          {
            sku: 'MOD-410',
            quantity: 2,
            unit_price: 525.0,
            tax_rate: 0.16,
          },
          {
            sku: 'MOD-820',
            quantity: 1,
            unit_price: 400.75,
            promo_code: 'PRIMAVERA10',
          },
        ],
        audit_tags: [],
      },
      null,
      2
    ),
  },
  {
    id: 'array-schema-merge',
    labelKey: 'f108.sample.arrayMerge',
    options: {
      rootClassName: 'SensorReading',
      namespaceName: 'Telemetry.Contracts',
      serializer: 'System.Text.Json',
      useRecords: true,
      useNullableReferenceTypes: true,
      sealClasses: false,
      numberDecimalAsDecimal: false,
    },
    json: JSON.stringify(
      [
        {
          sensor_code: 'TEMP-NORTE-01',
          recorded_at: '2026-05-01T08:00:00-06:00',
          celsius: 23.4,
          battery_pct: 94,
          firmware: '2.1.0',
        },
        {
          sensor_code: 'TEMP-NORTE-02',
          recorded_at: '2026-05-01T08:05:00-06:00',
          celsius: null,
          battery_pct: 88,
          alert_code: 'SENSOR_STANDBY',
        },
      ],
      null,
      2
    ),
  },
];
