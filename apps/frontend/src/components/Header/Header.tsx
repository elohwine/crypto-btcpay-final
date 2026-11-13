// components
import HeaderLeft from "./HeaderLeft";
import HeaderRight from "./HeaderRight";

// interfaces
interface IProps {
  icon?: string;
  title: string;
  showBack?: boolean;
}

const Header: React.FC<IProps> = ({ icon, title, showBack = false }) => (
  <header className="flex flex-center flex-space-between">
    <HeaderLeft icon={icon} title={title} showBack={showBack} />
    <HeaderRight />
  </header>
);

export default Header;
