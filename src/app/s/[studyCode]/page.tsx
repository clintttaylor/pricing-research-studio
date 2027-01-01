import { SurveyRunner } from "@/components/survey-runner";

export default async function SurveyPage({ params }: { params: Promise<{ studyCode: string }> }) {
  const { studyCode } = await params;
  return <SurveyRunner studyCode={studyCode} />;
}
