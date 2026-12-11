export {
  type ColorSpaceDefinition,
  ColorSpaceResources,
} from "./content-stream/color-space-resources/index";
export {
  ExtGState,
  type ExtGStateParameter,
  ExtGStateResources,
} from "./content-stream/ext-gstate/index";
export { Alpha } from "./content-stream/graphics-state/alpha/index";
export {
  BlendMode,
  BlendModes,
} from "./content-stream/graphics-state/blend-mode/index";
export { SoftMask } from "./content-stream/graphics-state/soft-mask/index";
export { TextFont } from "./content-stream/graphics-state/text-font/index";
export { PaintResources } from "./content-stream/paint-resources/index";
export {
  ContentStreamResources,
  type PreparedFormXObject,
} from "./content-stream/resources/index";
export {
  PdfPattern,
  type PdfPatternPaintType,
  PdfPatternPaintTypes,
  type PdfPatternTilingType,
  PdfPatternTilingTypes,
  type PdfPatternType,
  PdfPatternTypes,
} from "./document/resources/pattern/index";
export {
  PdfShading,
  type PdfShadingType,
  PdfShadingTypes,
} from "./document/resources/shading/index";
/**
 * `@pdfmod/core` — PDF処理エンジン。
 * ISO 32000-1:2008 (PDF 1.7) およびISO 32000-2:2020 (PDF 2.0) 準拠のPDF字句解析・構造解析を提供する。
 *
 * @packageDocumentation
 */

export {
  type ClippingPath,
  Color,
  ColorSpace,
  GraphicsState,
  GraphicsStateStack,
} from "./content-stream/graphics-state/index";
export type {
  ContentStreamInterpreterExecuteOptions,
  ContentStreamInterpreterResult,
  ImageXObjectDraw,
} from "./content-stream/interpreter/index";
export { ContentStreamInterpreter } from "./content-stream/interpreter/index";
export type { MarkedContentEntry } from "./content-stream/marked-content/index";
export { MarkedContentStack } from "./content-stream/marked-content/index";
export { OperandStack } from "./content-stream/operand-stack/index";
export type {
  OperatorHandler,
  OperatorHandlerContext,
} from "./content-stream/operator-registry/index";
export { OperatorRegistry } from "./content-stream/operator-registry/index";
export { ContentStreamTokenizer } from "./content-stream/tokenizer/index";
export type {
  DocumentMetadata,
  InheritedAttrs,
  LoadOptions,
  PageRotate,
  ParsedCatalog,
  ParsedDocumentInfo,
  PdfDocumentLoadError,
  PdfFormXObject,
  PdfImageXObject,
  PdfPageRectangle,
  PdfPostScriptXObject,
  PdfRectangle,
  PdfResourceCategory,
  PdfUnknownXObject,
  PdfXObject,
  ResolvedPage,
  ResolveInheritedOutcome,
  WalkPageTreeResult,
} from "./document/index";
export {
  CatalogParser,
  DocumentInfoParser,
  InheritanceResolver,
  PageTreeWalker,
  PDF_RESOURCE_CATEGORIES,
  PdfDocument,
  PdfHeader,
  PdfPage,
  PdfResources,
  PdfTrapped,
  PdfXObjectSubtype,
} from "./document/index";
export { NumberEx } from "./ext/number/index";
export { StringArrayEx } from "./ext/string-array/index";
export { Uint8ArrayEx } from "./ext/uint8-array/index";
export { Tokenizer } from "./lexer/index";
export type {
  ObjectStoreOptions,
  ObjectStoreSource,
  ObjectStreamHeaderEntry,
} from "./objects/index";
export {
  ObjectParser,
  ObjectStore,
  ObjectStreamHeader,
} from "./objects/index";
export type {
  AuthEvent,
  ContentStreamToken,
  CryptFilterMethod,
  LexicalToken,
  ObjectId,
  PdfArray,
  PdfBoolean,
  PdfCircularReferenceError,
  PdfDictionary,
  PdfError,
  PdfErrorCode,
  PdfIndirectObject,
  PdfIndirectRef,
  PdfInlineImageRequiredKeyMissingError,
  PdfInteger,
  PdfName,
  PdfNull,
  PdfOperatorIllegalStateError,
  PdfOperatorOperandCountMismatchError,
  PdfOperatorOperandMissingError,
  PdfOperatorOperandTypeMismatchError,
  PdfOperatorOperandValueOutOfRangeError,
  PdfOperatorPathNoCurrentPointError,
  PdfOperatorRegistryError,
  PdfParseError,
  PdfParseErrorCode,
  PdfReal,
  PdfStream,
  PdfString,
  PdfTypeMismatchError,
  PdfValue,
  PdfWarning,
  PdfWarningCode,
  ResolveRef,
  Token,
  TrailerDict,
  XRefCompressedEntry,
  XRefEntry,
  XRefFreeEntry,
  XRefTable,
  XRefUsedEntry,
} from "./pdf/index";
export {
  AesKeyMaterial,
  AuthEvents,
  ByteOffset,
  CryptFilter,
  CryptFilterMethods,
  CryptFilterSelector,
  CryptFilters,
  EncryptDictionary,
  EncryptError,
  EncryptedPermissions,
  FreeObjectNumber,
  GenerationNumber,
  IndirectRef,
  KeyLength,
  KeyLengths,
  ObjectNumber,
  Operator,
  OwnerEncryptedKey,
  OwnerKey,
  PdfObject,
  PdfVersion,
  Permissions,
  StandardAlgorithm,
  StandardSecurityHandler,
  TokenType,
  UserEncryptedKey,
  UserKey,
  V1R2,
  V1R3,
  V2R3,
  V4R4,
  V5R5,
  V5R6,
} from "./pdf/index";
export type { Brand } from "./utils/index";
export { LRUCache } from "./utils/index";
export * as Interop from "./utils/interop/index";
export * as Option from "./utils/option/index";
export * as Result from "./utils/result/index";
export type { FallbackScanResult } from "./xref/index";
export {
  parseTrailer,
  parseXRefTable,
  scanFallback,
  scanStartXRef,
} from "./xref/index";
