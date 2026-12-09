import { useNavigate } from 'react-router-dom';
import { RegistrationForm } from '@/components/RegistrationForm';
import { ToastContainer } from '@/components/ToastContainer';
import { userService } from '@/services';
import { useToastStore, useUserStore } from '@/stores';
import './RegisterPage.css';

/**
 * Full-screen registration page route component.
 * Manages the API submission logic and routing for the user registration flow.
 */
export const RegisterPage = () => {
  const navigate = useNavigate();
  const showToastNotification = useToastStore(
    (state) => state.showToastNotification,
  );

  /**
   * Submits user registration data to the backend API.
   * On success, auto-logs in the user and redirects to home.
   *
   * @param {Object} formData - Validated user registration details
   */
  const handleRegister = async (formData) => {
    try {
      const res = await userService.register(formData);
      if (res?.data?.user) {
        useUserStore.getState().login(res.data.user);
      }
      navigate('/');
    } catch (err) {
      const message =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err.message ||
        'Erro ao criar conta.';
      showToastNotification(message, 'error', '⚠️');
    }
  };

  return (
    <div className="register-page">
      {/* Main Registration Form Component */}
      <RegistrationForm onSubmit={handleRegister} />
      <ToastContainer />
    </div>
  );
};
