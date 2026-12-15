import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import schema from '../../contract/report.schema.json';

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(schema);

const ref = (name) => ajv.getSchema(`${schema.$id}#/definitions/${name}`);

export const validateReport = ref('report');
export const validateEnvelope = ref('envelope');

export function describeErrors(validator) {
  return (validator.errors || []).map((e) => `${e.instancePath || '/'} ${e.message}`).join('; ');
}
