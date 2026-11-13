import { useState } from "react";

import { Link, useNavigate, useSearchParams } from "react-router-dom";

// hooks
import useFormEvents from "../../hooks/useFormEvents";
import { useAuth } from "../../lib/auth";
import { notify } from "../../ui/notifications/notify";

// components
import Box from "../../components/Common/Box";
import MainLayout from "../../layouts/MainLayout";
import FormInput from "../../components/Forms/FormInput";
import FormButton from "../../components/Forms/FormButton";
import FormCheckbox from "../../components/Forms/FormCheckbox";

// mantine
import { DateInput } from "@mantine/dates";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";

// interfaces
interface IFormProps {
  email: string;
  phone: string;
  password: string;
  password1: string;
  name: string;
  lastname: string;
  citizenship: boolean;
  identityType: string;
  identityNumber: string;
  dateOfBirth: string;
  agreeToPolicies1: boolean;
  agreeToPolicies2: boolean;
  agreeToPolicies3: boolean;
}

const SignupScreen: React.FC = () => {
  const { onlyEmail } = useFormEvents();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signup } = useAuth();

  const [formValues, setFormValues] = useState<IFormProps>({
    email: "",
    phone: "",
    password: "",
    password1: "",
    name: "",
    lastname: "",
    citizenship: false,
    identityType: "",
    identityNumber: "",
    dateOfBirth: "",
    agreeToPolicies1: false,
    agreeToPolicies2: false,
    agreeToPolicies3: false,
  });
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  /**
   * Handles input changes in the sign-up form.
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
   * Handles checkbox changes in the sign-up form.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} e - The checkbox change event.
   * @returns {void}
   */
  const handleCheckboxChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ): void => {
    const { name, checked } = e.target;

    setFormValues({
      ...formValues,
      [name]: checked,
    });
  };

  /**
   * Handles the form submission for the sign-up screen.
   *
   * @param {React.FormEvent<HTMLFormElement>} e - The form submission event.
   * @returns {void}
   */
  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    e.preventDefault();
    if (!formValues.agreeToPolicies1) {
      notify.error("You must accept policies to continue");
      return;
    }
    if (formValues.password !== formValues.password1) {
      notify.error("Password confirmation does not match");
      return;
    }
    setIsLoading(true);
    try {
      await signup(
        formValues.email,
        formValues.password,
        formValues.name,
        formValues.dateOfBirth || undefined,
        formValues.phone,
        rememberMe,
        searchParams.get("invite_code") || undefined
      );
      navigate("/dashboard");
    } catch (error) {
      // Error handled in auth.tsx
    } finally {
      setIsLoading(false);
    }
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
                <h1 className="form-title center">Sign up</h1>
                <p className="form-desc center">
                  Create your account to access dashboard, balances,
                  and spot trading tools.
                </p>
                <form noValidate className="form" onSubmit={handleSubmit}>
                  <div className="form-elements">
                    <div className="form-line">
                      <div className="full-width">
                        <label htmlFor="email">Email address</label>
                        <FormInput
                          type="email"
                          name="email"
                          onKeyDown={onlyEmail}
                          onChange={handleChange}
                          value={formValues.email}
                          placeholder="Enter your email address"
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
                        <label htmlFor="password1">Password confirmation</label>
                        <FormInput
                          type="password"
                          name="password1"
                          onChange={handleChange}
                          value={formValues.password1}
                          placeholder="Re-enter your password"
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="full-width">
                        <label htmlFor="name">Name</label>
                        <FormInput
                          type="text"
                          name="name"
                          onChange={handleChange}
                          value={formValues.name}
                          placeholder="Enter your name"
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="full-width">
                        <label htmlFor="lastname">Last name</label>
                        <FormInput
                          type="text"
                          name="lastname"
                          onChange={handleChange}
                          value={formValues.lastname}
                          placeholder="Enter your last name"
                        />
                      </div>
                    </div>

                    <div className="form-line">
                      <div className="full-width">
                        <label htmlFor="dateOfBirth">Date of Birth</label>
                        <DateInput
                          value={
                            formValues.dateOfBirth
                              ? new Date(formValues.dateOfBirth)
                              : null
                          }
                          onChange={(date: any) =>
                            setFormValues({
                              ...formValues,
                              dateOfBirth: date
                                ? new Date(date).toISOString().split("T")[0]
                                : "",
                            })
                          }
                          placeholder="Select your date of birth"
                        />
                      </div>
                    </div>

                    <div className="form-line">
                      <div className="full-width">
                        <label htmlFor="phone">Phone Number</label>
                        <PhoneInput
                          value={formValues.phone}
                          onChange={(value) =>
                            setFormValues({ ...formValues, phone: value || "" })
                          }
                          placeholder="Enter your phone number"
                          international
                          defaultCountry="US"
                        />
                      </div>
                    </div>

                    <div className="form-line">
                      <div className="full-width">
                        <FormCheckbox
                          name="agreeToPolicies1"
                          onChange={handleCheckboxChange}
                          checked={formValues.agreeToPolicies1}
                          text={`I have read the Privacy Policy and Terms of Use, and I accept the User Agreement.`}
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="full-width">
                        <FormCheckbox
                          name="rememberMe"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          text="Remember me on this device"
                        />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="buttons">
                        <FormButton text="Sign up" disabled={isLoading || !formValues.agreeToPolicies1} />
                      </div>
                    </div>
                    <div className="form-line">
                      <div className="center">
                        <p>
                          Do you have an account? <Link to="/auth">Sign in</Link>.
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

export default SignupScreen;
