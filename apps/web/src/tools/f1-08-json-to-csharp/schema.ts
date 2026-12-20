import { LIMITS } from '@/core/limits';

export type CSharpSerializer = 'System.Text.Json' | 'Newtonsoft.Json' | 'none';

export interface JsonToCSharpOptions {
  rootClassName: string;
  namespaceName: string;
  serializer: CSharpSerializer;
  useRecords: boolean;
  useNullableReferenceTypes: boolean;
  sealClasses: boolean;
  numberDecimalAsDecimal: boolean;
}

export interface GeneratedCSharpProperty {
  csharpName: string;
  jsonKey: string;
  csharpType: string;
  requiresMappingAttribute: boolean;
  isNullable: boolean;
}

export interface GeneratedCSharpType {
  className: string;
  jsonPath: string;
  properties: GeneratedCSharpProperty[];
}

export interface JsonToCSharpOutput {
  code: string;
  rootTypeName: string;
  isRootCollection: boolean;
  generatedTypes: GeneratedCSharpType[];
  classCount: number;
  propertyCount: number;
}

export const JSON_TO_CSHARP_LIMITS = {
  MAX_BYTES: LIMITS.MAX_TEXT_BYTES,
  MAX_DEPTH: 64,
} as const;

export const DEFAULT_JSON_TO_CSHARP_OPTIONS: JsonToCSharpOptions = {
  rootClassName: 'RootModel',
  namespaceName: 'Generated.Models',
  serializer: 'System.Text.Json',
  useRecords: false,
  useNullableReferenceTypes: true,
  sealClasses: false,
  numberDecimalAsDecimal: false,
};
