import { Routes, Route } from "react-router-dom";

// pages
import MarketScreen from "../screens/Market/MarketScreen";
import LandingPage from "../screens/Landing/LandingPage";
import SigninScreen from "../screens/Members/SigninScreen";
import SignupScreen from "../screens/Members/SignupScreen";
import ForgotScreen from "../screens/Members/ForgotScreen";
import ProfileScreen from "../screens/Members/ProfileScreen";
import CapitalScreen from "../screens/Capital/CapitalScreen";
import NotFoundScreen from "../screens/NotFound/NotFoundScreen";
import DashboardScreen from "../screens/Dashboard/DashboardScreen";
import TransactionsScreen from "../screens/Transactions/TransactionsScreen";
import ProtectedRoute from "../components/Common/ProtectedRoute";
import DepositScreen from "../screens/Wallet/DepositScreen";
import TransferScreen from "../screens/Wallet/TransferScreen";
import WithdrawScreen from "../screens/Wallet/WithdrawScreen";
import TeamScreen from "../screens/Team/TeamScreen";
import StatementsScreen from "../screens/Statements/StatementsScreen";
import NotificationsScreen from "../screens/Notifications/NotificationsScreen";
import MiningScreen from "../screens/Mining/MiningScreen";
import InfoScreen from "../screens/Support/InfoScreen";
import AdminScreen from "../screens/Admin/AdminScreen";

const Navigation: React.FC = () => (
  <Routes>
    <Route path="/admin" element={<ProtectedRoute><AdminScreen /></ProtectedRoute>} />
    <Route path="/" element={<LandingPage />} />
    <Route path="/market" element={<MarketScreen />} />
    <Route path="/trade/:symbol" element={<MarketScreen />} />
    <Route path="/landing" element={<LandingPage />} />
    <Route path="/auth" element={<SigninScreen />} />
    <Route path="/auth/register" element={<SignupScreen />} />
    <Route path="/members/signin" element={<SigninScreen />} />
    <Route path="/members/signup" element={<SignupScreen />} />
    <Route path="/terms" element={<InfoScreen />} />
    <Route path="/privacy" element={<InfoScreen />} />
    <Route path="/faq" element={<InfoScreen />} />
    <Route path="/support" element={<InfoScreen />} />
    <Route
      path="/me"
      element={
        <ProtectedRoute>
          <ProfileScreen />
        </ProtectedRoute>
      }
    />
    <Route
      path="/members"
      element={
        <ProtectedRoute>
          <ProfileScreen />
        </ProtectedRoute>
      }
    />
    <Route
      path="/capital"
      element={<CapitalScreen />}
    />
    <Route
      path="/dashboard"
      element={
        <ProtectedRoute>
          <DashboardScreen />
        </ProtectedRoute>
      }
    />
    <Route
      path="/mining"
      element={
        <ProtectedRoute>
          <MiningScreen />
        </ProtectedRoute>
      }
    />
    <Route
      path="/deposit"
      element={<DepositScreen />}
    />
    <Route
      path="/transfer"
      element={
        <ProtectedRoute>
          <TransferScreen />
        </ProtectedRoute>
      }
    />
    <Route
      path="/withdraw"
      element={<WithdrawScreen />}
    />
    <Route
      path="/team"
      element={
        <ProtectedRoute>
          <TeamScreen />
        </ProtectedRoute>
      }
    />
    <Route
      path="/statements"
      element={
        <ProtectedRoute>
          <StatementsScreen />
        </ProtectedRoute>
      }
    />
    <Route
      path="/notifications"
      element={
        <ProtectedRoute>
          <NotificationsScreen />
        </ProtectedRoute>
      }
    />
    <Route
      path="/transactions"
      element={
        <ProtectedRoute>
          <TransactionsScreen />
        </ProtectedRoute>
      }
    />
    <Route path="/members/forgot-password" element={<ForgotScreen />} />
    <Route path="*" element={<NotFoundScreen />} />
  </Routes>
);

export default Navigation;
