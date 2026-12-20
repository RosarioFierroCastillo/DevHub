import { describe, expect, it } from 'vitest';
import { convertJsonToCSharp, sanitizeNamespaceName, toPascalCaseIdentifier } from './engine';
import { JSON_TO_CSHARP_SAMPLES } from './samples';

describe('F1-08 JSON to C# Classes engine', () => {
  it('converts arbitrary JSON keys into valid PascalCase C# identifiers while preserving original JSON mapping', () => {
    const input = JSON.stringify({
      '123-item': 'alpha',
      '$type': 'custom',
      class: 'reserved',
      user_name: 'carlos',
      '': 'empty-key',
    });

    const res = convertJsonToCSharp(input, {
      rootClassName: 'Payload',
      serializer: 'System.Text.Json',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const code = res.data.code;
    expect(code).toContain('[JsonPropertyName("123-item")]');
    expect(code).toContain('public string Prop123Item { get; set; } = string.Empty;');

    expect(code).toContain('[JsonPropertyName("$type")]');
    expect(code).toContain('public string Type { get; set; } = string.Empty;');

    expect(code).toContain('[JsonPropertyName("class")]');
    expect(code).toContain('public string ClassValue { get; set; } = string.Empty;');

    expect(code).toContain('[JsonPropertyName("user_name")]');
    expect(code).toContain('public string UserName { get; set; } = string.Empty;');

    expect(code).toContain('[JsonPropertyName("")]');
    expect(code).toContain('public string EmptyKeyProperty { get; set; } = string.Empty;');
  });

  it('prevents CS0542 collision when a property name matches its enclosing class name', () => {
    const input = JSON.stringify({
      order: 'ORD-01',
      status: {
        status: 'ACTIVE',
      },
    });

    const res = convertJsonToCSharp(input, {
      rootClassName: 'Order',
      serializer: 'System.Text.Json',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    // Enclosing root class is Order -> property "order" becomes OrderValue
    expect(res.data.code).toContain('public class Order');
    expect(res.data.code).toContain('[JsonPropertyName("order")]');
    expect(res.data.code).toContain('public string OrderValue { get; set; } = string.Empty;');

    // Enclosing nested class is Status -> property "status" becomes StatusValue
    expect(res.data.code).toContain('public class Status');
    expect(res.data.code).toContain('[JsonPropertyName("status")]');
    expect(res.data.code).toContain('public string StatusValue { get; set; } = string.Empty;');
  });

  it('deduplicates sibling property collisions (e.g., user_name vs user-name vs userName)', () => {
    const input = JSON.stringify({
      user_name: 'one',
      'user-name': 'two',
      userName: 'three',
    });

    const res = convertJsonToCSharp(input, {
      rootClassName: 'CollisionDemo',
      serializer: 'Newtonsoft.Json',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.code).toContain('using Newtonsoft.Json;');
    expect(res.data.code).toContain('[JsonProperty("user_name")]');
    expect(res.data.code).toContain('public string UserName { get; set; } = string.Empty;');
    expect(res.data.code).toContain('[JsonProperty("user-name")]');
    expect(res.data.code).toContain('public string UserName2 { get; set; } = string.Empty;');
    expect(res.data.code).toContain('[JsonProperty("userName")]');
    expect(res.data.code).toContain('public string UserName3 { get; set; } = string.Empty;');
    expect(res.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('disambiguates nested class name collisions cleanly across branches', () => {
    const input = JSON.stringify({
      billing: {
        address: { street: 'Av. Reforma 100', zip: 1000 },
      },
      shipping: {
        address: { street: 'Calle Norte 20', instructions: 'Puerta azul' },
      },
    });

    const res = convertJsonToCSharp(input, { rootClassName: 'Checkout' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const classNames = res.data.generatedTypes.map((t) => t.className);
    expect(classNames).toContain('Checkout');
    expect(classNames).toContain('Billing');
    expect(classNames).toContain('Shipping');
    expect(classNames).toContain('Address');
    expect(classNames).toContain('Address2');
  });

  it('merges schemas across elements of an array of objects and marks missing or null fields as nullable', () => {
    const input = JSON.stringify([
      {
        id: 1,
        score: 10,
        active: true,
        label: 'first',
        created_at: '2026-04-12T10:00:00Z',
      },
      {
        id: 2,
        score: 15.5,
        active: null,
        extra_note: 'only in second',
        created_at: '2026-04-12T11:00:00Z',
      },
    ]);

    const res = convertJsonToCSharp(input, {
      rootClassName: 'MetricEntry',
      numberDecimalAsDecimal: true,
      useRecords: true,
      sealClasses: true,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.isRootCollection).toBe(true);
    expect(res.data.rootTypeName).toBe('List<MetricEntry>');
    expect(res.data.code).toContain('public sealed record MetricEntry');
    // id present in both as int -> non-nullable int
    expect(res.data.code).toContain('public int Id { get; init; }');
    // score merged int + float with numberDecimalAsDecimal -> decimal
    expect(res.data.code).toContain('public decimal Score { get; init; }');
    // active is bool + null -> bool?
    expect(res.data.code).toContain('public bool? Active { get; init; }');
    // label missing in 2nd element -> string?
    expect(res.data.code).toContain('public string? Label { get; init; }');
    // extra_note missing in 1st element -> string?
    expect(res.data.code).toContain('public string? ExtraNote { get; init; }');
    // created_at ISO-8601 in all -> DateTimeOffset
    expect(res.data.code).toContain('public DateTimeOffset CreatedAt { get; init; }');
  });

  it('reports ambiguous inferences explicitly in warnings (empty array, always-null property, mixed array)', () => {
    const input = JSON.stringify({
      always_null: null,
      empty_items: [],
      heterogeneous: [1, 'two', true],
    });

    const res = convertJsonToCSharp(input);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.code).toContain('public object? AlwaysNull { get; set; }');
    expect(res.data.code).toContain('public List<object?> EmptyItems { get; set; } = new();');
    expect(res.data.code).toContain('public List<object?> Heterogeneous { get; set; } = new();');
    expect(res.warnings.some((w) => w.includes('always_null'))).toBe(true);
    expect(res.warnings.some((w) => w.includes('empty_items'))).toBe(true);
    expect(res.warnings.some((w) => w.includes('heterogeneous'))).toBe(true);
  });

  it('handles Int64 (long), Guid, serializer="none", and disabled nullable reference types', () => {
    const input = JSON.stringify({
      big_count: 9_000_000_000,
      correlation_id: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Reporte',
    });

    const res = convertJsonToCSharp(input, {
      serializer: 'none',
      namespaceName: '',
      useNullableReferenceTypes: false,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.code).not.toContain('#nullable enable');
    expect(res.data.code).not.toContain('namespace ');
    expect(res.data.code).not.toContain('[JsonProperty');
    expect(res.data.code).toContain('public long BigCount { get; set; }');
    expect(res.data.code).toContain('public Guid CorrelationId { get; set; }');
    expect(res.data.code).toContain('public string Title { get; set; }');
  });

  it('rejects empty, malformed, primitive root, or empty root array inputs cleanly without throwing', () => {
    expect(convertJsonToCSharp('   ').ok).toBe(false);

    const badJson = convertJsonToCSharp('{"a": 1,}');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.code).toBe('INVALID_JSON');

    const primRoot = convertJsonToCSharp('"hello"');
    expect(primRoot.ok).toBe(false);
    if (!primRoot.ok) expect(primRoot.code).toBe('UNSUPPORTED_ROOT_TYPE');

    const emptyArr = convertJsonToCSharp('[]');
    expect(emptyArr.ok).toBe(false);
    if (!emptyArr.ok) expect(emptyArr.code).toBe('EMPTY_ROOT_ARRAY');
  });

  it('formats synthetic samples cleanly and deterministically', () => {
    for (const sample of JSON_TO_CSHARP_SAMPLES) {
      const r1 = convertJsonToCSharp(sample.json, sample.options);
      const r2 = convertJsonToCSharp(sample.json, sample.options);
      expect(r1.ok).toBe(true);
      expect(r2).toEqual(r1);
    }
    expect(toPascalCaseIdentifier('class', 'Model')).toBe('ClassModel');
    expect(sanitizeNamespaceName('my-app.v1.models')).toBe('MyApp.V1.Models');
  });
});
