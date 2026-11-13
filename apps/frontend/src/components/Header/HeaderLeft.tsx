import { useNavigate } from "react-router-dom";

// interfaces
interface IProps {
  icon?: string;
  title: string;
  showBack?: boolean;
}

const HeaderLeft: React.FC<IProps> = ({ icon, title, showBack = false }) => {
  const navigate = useNavigate();

  return (
    <div className="header-left nowrap no-select">
      {showBack && (
        <button
          type="button"
          className="pointer"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          title="Go back"
        >
          <i className="material-icons">arrow_back</i>
        </button>
      )}
      {icon && !showBack && (
        <span className="header-left-icon" aria-hidden>
          <i className="material-icons">{icon}</i>
        </span>
      )}
      <h1>{title}</h1>
    </div>
  );
};

export default HeaderLeft;
