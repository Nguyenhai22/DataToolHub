import type { ToolSpec } from '../types'
import { calculatorSpecs } from './calculators'
import { dataQualitySpecs } from './data_quality'
import { joinAudit, ndjsonContract } from './data_quality/diagnostics'
import { developerSpecs } from './developer_text'
import { excelCsvSpecs } from './excel_csv'
import { imageFileSpecs } from './image_file'
import { industrialSpecs } from './industrial'
import { powerbiSpecs } from './powerbi_dax'
import { productionSpecs } from './production_qc'
import { sqlSpecs } from './sql_db'
import { forecastSpecs } from './forecast'

/** Gộp spec của tất cả nhóm – thêm công cụ mới chỉ cần khai báo ở toolRegistry.ts + spec trong nhóm tương ứng. */
export const specs: Record<string, ToolSpec> = {
  ...excelCsvSpecs, ...sqlSpecs, ...powerbiSpecs, ...developerSpecs, ...dataQualitySpecs, ...productionSpecs, ...imageFileSpecs, ...calculatorSpecs,
  'join-cardinality-audit': joinAudit,
  'ndjson-contract-checker': ndjsonContract,
  ...industrialSpecs,
  ...forecastSpecs,
}
