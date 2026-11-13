import { useState } from "react";

import { Link, useNavigate, useSearchParams } from "react-router-dom";

// hooks
import useFormEvents from "../../hooks/useFormEvents";
import { useAuth } from "../../lib/auth";

// components
import Box from "../../components/Common/Box";
import MainLayout from "../../layouts/MainLayout";
import FormInput from "../../components/Forms/FormInput";
import FormButton from "../../components/Forms/FormButton";
import FormCheckbox from "../../components/Forms/FormCheckbox";

// interfaces
interface IFormProps {
  email: string;
  password: string;
  rememberMe: boolean;
  agreeToPolicies: boolean;
}

const SigninScreen: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  useFormEvents();
  const { signin } = useAuth();
  const [formValues, setFormValues] = useState<IFormProps>({
    email: "",
    password: "",
    rememberMe: true,
    agreeToPolicies: true,
  });
  const [isLoading, setIsLoading] = useState(false);

  // auth
  const handleLogin = async (email: string, password: string, rememberMe = true) => {
    setIsLoading(true);
    try {
      await signin(email, password, rememberMe);
      navigate(searchParams.get("redirect") || "/dashboard");
    } catch (error) {
      // Error is handled in auth.tsx with notify
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Handles input changes in the sign-in form.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} e - The input change event.
   * @returns {void}
   */
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const { name, value } = e.target;

    setFormValues({
      ...formValues,
      [name]: value,
    });
  };

  /**
   * Handles the form submission for the sign-in screen.
   *
   * @param {React.FormEvent<HTMLFormElement>} e - The form submission event.
   * @returns {void}
   */
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (!formValues.agreeToPolicies) return;
    handleLogin(formValues.email, formValues.password, formValues.rememberMe);
  };

  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = e.target;
    setFormValues({
      ...formValues,
      [name]: checked,
    });
  };

  return (
    <MainLayout>
      <div className="flex flex-center full-height auth-shell">
        <div className="login auth-panel no-select">
          <Box>
            <div className="box-vertical-padding box-horizontal-padding">
              <div>
                <div className="form-logo center">
                  <img
                    draggable="false"
                    alt="Magnum Experts"
                    src={`${process.env.PUBLIC_URL}/images/magnum-experts-logo.svg`}
                  />
                </div>
                <h1 className="form-title center">Welcome back</h1>
                <p className="form-desc center">
                  Sign in to access your account, balances, and spot trading dashboard.
                </p>
                <form noValidate className="form" onSubmit={handleSubmit}>
                  <div className="form-elements">
                    <div className="form-line">
                      <div className="full-width">
                        <label htmlFor="email">Email</label>
                        <FormInput
                          type="email"
                          name="email"
                          onChange={handleChange}
                          value={(formValues as any).email}
                          placeholder="Enter your email"
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="full-width">
                        <label htmlFor="password">Password</label>
                        <FormInput
                          type="password"
                          name="password"
                          onChange={handleChange}
                          value={formValues.password}
                          placeholder="Enter your password"
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="full-width">
                        <FormCheckbox
                          name="rememberMe"
                          onChange={handleCheckboxChange}
                          checked={formValues.rememberMe}
                          text="Remember me"
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="full-width right">
                        <Link to="/members/forgot-password">
                          Forgot password
                        </Link>
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="full-width">
                        <FormCheckbox
                          name="agreeToPolicies"
                          onChange={handleCheckboxChange}
                          checked={formValues.agreeToPolicies}
                          text="I agree to the Terms of Service and Privacy Policy."
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="buttons">
                        <FormButton
                          text="Sign in"
                          disabled={isLoading || !formValues.agreeToPolicies}
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="center">
                        <p>
                          If you don't have an account, create a{" "}
                          <Link to="/auth/register">new account</Link>.
                        </p>
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="links">
                        <Link to="/terms">Terms</Link>
                        <Link to="/privacy">Privacy</Link>
                        <Link to="/support">Support</Link>
                      </div>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </Box>
        </div>
      </div>
    </MainLayout>
  );
};

export default SigninScreen;
