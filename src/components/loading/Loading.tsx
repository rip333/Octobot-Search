import React from 'react';
import styles from './Loading.module.css';
import { ClipLoader } from "react-spinners";

const Loading: React.FC = () => {
 
    return (
        <div className={styles.Loading}>
          <ClipLoader color="var(--color-accent)" size={48} />
        </div>
    );
};

export default Loading;
