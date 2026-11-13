import { Card, List, Stack, Text, Title } from "@mantine/core";
import { useLocation } from "react-router-dom";
import SiteLayout from "../../layouts/SiteLayout";
import Header from "../../components/Header/Header";
import AppBottomTabs from "../../components/Common/AppBottomTabs";

const pageMap: Record<string, { title: string; intro: string; items: string[] }> = {
  "/terms": {
    title: "Terms of Service",
    intro: "These terms govern access to the platform and all capital, payout, and referral operations.",
    items: [
      "Users must provide accurate identity details where required for account integrity.",
      "Capital, transfers, and withdrawals are subject to platform policy and network compliance.",
      "The platform may suspend activity if rules, fraud checks, or settlement conditions are violated.",
    ],
  },
  "/privacy": {
    title: "Privacy Policy",
    intro: "We handle account data, wallet activity, referral stats, and communications only as needed for platform service delivery.",
    items: [
      "User data is used to operate authentication, balances, and account security.",
      "Referral identifiers and account metadata may be used in the team and compensation dashboard.",
      "We do not disclose personal data except as required by law or to support wallet and payout operations.",
    ],
  },
  "/faq": {
    title: "FAQs",
    intro: "Common platform questions and guidance for first-time users.",
    items: [
      "How do I start? Create an account, agree to the policy, and fund a deposit.",
      "When do compounding drops occur? The platform updates twice per day according to the activity cycle.",
      "Can I withdraw earnings? Withdrawals are allowed only once the withdrawal rules and payout limits are satisfied.",
    ],
  },
  "/support": {
    title: "Support",
    intro: "For account issues, payout questions, and platform assistance, contact the support channel listed in the app.",
    items: [
      "Use the support contact in the app or the official Telegram channel for account help.",
      "Include your email, wallet network, and deposit or payout reference when requesting support.",
      "Platform support can help with payouts, account verification, and onboarding questions.",
    ],
  },
};

const InfoScreen: React.FC = () => {
  const location = useLocation();
  const page = pageMap[location.pathname] || pageMap["/support"];

  return (
    <SiteLayout>
      <div className="app-shell">
        <Header icon="info" title={page.title} />
        <Card radius="xl" withBorder>
          <Stack gap="sm">
            <Text size="sm" c="dimmed">{page.intro}</Text>
            <List spacing="sm" size="sm">
              {page.items.map((item) => (
                <List.Item key={item}>{item}</List.Item>
              ))}
            </List>
          </Stack>
        </Card>
        <AppBottomTabs />
      </div>
    </SiteLayout>
  );
};

export default InfoScreen;
