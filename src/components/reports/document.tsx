import type { ReportSnapshot } from '@/lib/engine';
import type { ReportNames } from '@/lib/reportNames';
import { BankRecDocument } from './bankrec';
import { CDRecDocument } from './cdrec';
import { CDRegDocument } from './cdreg';
import { SummaryDocument } from './summary';

export function ReportDocument({ report, names }: { report: ReportSnapshot; names: ReportNames }) {
  switch (report.type) {
    case 'CDREC': return <CDRecDocument r={report} names={names} />;
    case 'CDREG': return <CDRegDocument r={report} names={names} />;
    case 'SUMMARY': return <SummaryDocument r={report} names={names} />;
    case 'BANKREC': return <BankRecDocument r={report} names={names} />;
  }
}
